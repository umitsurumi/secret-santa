import { randomInt } from "node:crypto";
import { prisma } from "./db";

export interface Match {
    participantId: string;
    targetId: string;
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
 * @param activityId 活动ID
 * @returns 匹配结果
 */
export async function performMatching(activityId: string): Promise<boolean> {
    try {
        await prisma.$transaction(async (tx) => {
            // 获取活动信息
            const activity = await tx.activity.findUnique({
                where: { id: activityId },
                include: {
                    participants: {
                        select: { id: true },
                    },
                },
            });

            if (!activity) {
                throw new Error("Activity not found");
            }

            if (activity.scrubbedAt !== null) {
                throw new Error("Activity sensitive data has been scrubbed");
            }

            if (activity.status !== "OPEN") {
                throw new Error("Activity is not in OPEN state");
            }

            if (activity.participants.length < 2) {
                throw new Error("At least 2 participants required for matching");
            }

            const matches = buildGiftCircle(
                activity.participants.map((participant) => participant.id)
            );

            if (!validateMatches(matches)) {
                throw new Error("Generated matching is invalid");
            }

            // 更新每个参与者的targetId
            for (const match of matches) {
                await tx.participant.update({
                    where: { id: match.participantId },
                    data: { targetId: match.targetId },
                });
            }

            // 条件更新活动状态，防止并发重入
            const updated = await tx.activity.updateMany({
                where: { id: activityId, status: "OPEN", scrubbedAt: null },
                data: { status: "MATCHED" },
            });

            if (updated.count !== 1) {
                throw new Error("Activity is no longer open for matching");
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
