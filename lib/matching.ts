import { randomInt } from "node:crypto";
import { prisma } from "./db";

export interface Match {
    participantId: string;
    targetId: string;
}

export type MatchingErrorCode =
    | "ACTIVITY_NOT_FOUND"
    | "ACTIVITY_SCRUBBED"
    | "ACTIVITY_NOT_OPEN"
    | "NOT_ENOUGH_PARTICIPANTS"
    | "INVALID_MATCHING";

/**
 * 抽选业务错误：路由层据此映射 400 / 403 / 404 / 409，避免并发冲突被吞成 500
 */
export class MatchingError extends Error {
    readonly code: MatchingErrorCode;

    constructor(code: MatchingErrorCode, message: string) {
        super(message);
        this.name = "MatchingError";
        this.code = code;
    }
}

/**
 * Fisher-Yates 洗牌（crypto.randomInt 无模偏差），构建单一闭环
 */
export function buildGiftCircle(participantIds: string[]): Match[] {
    if (participantIds.length < 2) {
        throw new Error("At least 2 participants required for matching");
    }

    const shuffled = [...participantIds];
    for (let i = shuffled.length - 1; i > 0; i--) {
        const j = randomInt(0, i + 1);
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }

    return shuffled.map((participantId, index) => ({
        participantId,
        targetId: shuffled[(index + 1) % shuffled.length],
    }));
}

/**
 * 执行匹配算法（读取、校验、写入全部在同一个事务内）
 * 事务开头先用条件更新抢占并锁定 Activity 行，避免并发抽选或擦除穿插写入
 * @param activityId 活动ID
 * @returns 匹配结果
 */
export async function performMatching(activityId: string): Promise<boolean> {
    try {
        await prisma.$transaction(async (tx) => {
            // 先条件抢占 Activity：锁定行并把状态切到 MATCHED。
            // 并发请求会在此串行化；任一后续校验失败都会随事务回滚恢复 OPEN。
            const claimed = await tx.activity.updateMany({
                where: { id: activityId, status: "OPEN", scrubbedAt: null },
                data: { status: "MATCHED" },
            });

            if (claimed.count !== 1) {
                const current = await tx.activity.findUnique({
                    where: { id: activityId },
                    select: { status: true, scrubbedAt: true },
                });

                if (!current) {
                    throw new MatchingError(
                        "ACTIVITY_NOT_FOUND",
                        "Activity not found"
                    );
                }

                if (current.scrubbedAt !== null) {
                    throw new MatchingError(
                        "ACTIVITY_SCRUBBED",
                        "Activity sensitive data has been scrubbed"
                    );
                }

                throw new MatchingError(
                    "ACTIVITY_NOT_OPEN",
                    `Activity is not in OPEN state (current: ${current.status})`
                );
            }

            // 抢占成功后读取参与者；活动此时已锁定为 MATCHED
            const activity = await tx.activity.findUnique({
                where: { id: activityId },
                include: {
                    participants: {
                        select: { id: true },
                    },
                },
            });

            if (!activity) {
                throw new MatchingError(
                    "ACTIVITY_NOT_FOUND",
                    "Activity not found"
                );
            }

            if (activity.participants.length < 2) {
                throw new MatchingError(
                    "NOT_ENOUGH_PARTICIPANTS",
                    "At least 2 participants required for matching"
                );
            }

            const matches = buildGiftCircle(
                activity.participants.map((participant) => participant.id)
            );

            if (!validateMatches(matches)) {
                throw new MatchingError(
                    "INVALID_MATCHING",
                    "Generated matching is invalid"
                );
            }

            // 更新每个参与者的targetId
            for (const match of matches) {
                await tx.participant.update({
                    where: { id: match.participantId },
                    data: { targetId: match.targetId },
                });
            }
        });

        return true;
    } catch (error) {
        console.error("Matching failed:", error);
        throw error;
    }
}

/**
 * 验证匹配是否有效（无自匹配、无重复、单一连通闭环）
 */
export function validateMatches(matches: Match[]): boolean {
    if (matches.length < 2) {
        return false;
    }

    const participantSet = new Set<string>();
    const targetSet = new Set<string>();
    const targetByParticipant = new Map<string, string>();

    for (const match of matches) {
        // 检查自匹配
        if (match.participantId === match.targetId) {
            return false;
        }

        // 检查重复
        if (
            participantSet.has(match.participantId) ||
            targetSet.has(match.targetId)
        ) {
            return false;
        }

        participantSet.add(match.participantId);
        targetSet.add(match.targetId);
        targetByParticipant.set(match.participantId, match.targetId);
    }

    if (participantSet.size !== targetSet.size) {
        return false;
    }

    for (const targetId of targetSet) {
        if (!participantSet.has(targetId)) {
            return false;
        }
    }

    // 从起点走 matches.length 步，必须恰好回到起点且覆盖全部节点
    const start = matches[0].participantId;
    const visited = new Set<string>([start]);
    let current = start;

    for (let step = 0; step < matches.length; step++) {
        const next = targetByParticipant.get(current);
        if (!next) {
            return false;
        }

        current = next;
        if (current === start) {
            return step === matches.length - 1 && visited.size === matches.length;
        }

        if (visited.has(current)) {
            return false;
        }
        visited.add(current);
    }

    return false;
}
