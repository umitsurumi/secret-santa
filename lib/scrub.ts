import { prisma } from "./db";

export interface ScrubResult {
    scrubbedAt: Date;
    alreadyScrubbed: boolean;
}

/**
 * 擦除单个活动的参与者敏感信息（幂等）
 * alreadyScrubbed 为 true 表示本次调用没有真正执行擦除
 */
export async function scrubActivitySensitiveData(
    activityId: string
): Promise<ScrubResult> {
    return prisma.$transaction(async (tx) => {
        const activity = await tx.activity.findUnique({
            where: { id: activityId },
            select: { id: true, scrubbedAt: true },
        });

        if (!activity) {
            throw new Error("Activity not found");
        }

        if (activity.scrubbedAt) {
            return { scrubbedAt: activity.scrubbedAt, alreadyScrubbed: true };
        }

        const scrubbedAt = new Date();
        const updated = await tx.activity.updateMany({
            where: { id: activityId, scrubbedAt: null },
            data: { scrubbedAt },
        });

        // 并发下已被其他请求擦除：返回已有时间，保持幂等
        if (updated.count === 0) {
            const current = await tx.activity.findUnique({
                where: { id: activityId },
                select: { scrubbedAt: true },
            });

            if (!current) {
                throw new Error("Activity not found");
            }

            return {
                scrubbedAt: current.scrubbedAt ?? scrubbedAt,
                alreadyScrubbed: true,
            };
        }

        await tx.participant.updateMany({
            where: { activityId },
            data: {
                realName: null,
                phone: null,
                address: null,
                socialAccount: null,
            },
        });

        return { scrubbedAt, alreadyScrubbed: false };
    });
}

/**
 * 批量擦除截止时间超过 expireDays 天的活动
 */
export async function scrubExpiredActivities(
    expireDays = 30,
    now = new Date()
): Promise<{ scrubbedCount: number; activityIds: string[] }> {
    const cutoff = new Date(now.getTime() - expireDays * 86_400_000);

    const expiredActivities = await prisma.activity.findMany({
        where: {
            scrubbedAt: null,
            deadline: { lt: cutoff },
        },
        select: { id: true },
        orderBy: { deadline: "asc" },
    });

    const activityIds: string[] = [];

    for (const activity of expiredActivities) {
        try {
            const result = await scrubActivitySensitiveData(activity.id);

            // 并发场景下可能已被其他请求擦除，只统计本轮真正擦除的活动
            if (!result.alreadyScrubbed) {
                activityIds.push(activity.id);
            }
        } catch (error) {
            // 单条活动失败（如活动在间隙被删除或临时错误）不应中断整批任务
            console.error(`批量擦除活动 ${activity.id} 失败:`, error);
        }
    }

    return { scrubbedCount: activityIds.length, activityIds };
}
