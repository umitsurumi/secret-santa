import { prisma } from "./db";

/**
 * 擦除单个活动的参与者敏感信息（幂等，返回首次擦除时间）
 */
export async function scrubActivitySensitiveData(
    activityId: string
): Promise<Date> {
    return prisma.$transaction(async (tx) => {
        const activity = await tx.activity.findUnique({
            where: { id: activityId },
            select: { id: true, scrubbedAt: true },
        });

        if (!activity) {
            throw new Error("Activity not found");
        }

        if (activity.scrubbedAt) {
            return activity.scrubbedAt;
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

            return current.scrubbedAt ?? scrubbedAt;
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

        return scrubbedAt;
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
        await scrubActivitySensitiveData(activity.id);
        activityIds.push(activity.id);
    }

    return { scrubbedCount: activityIds.length, activityIds };
}
