import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const dbMock = vi.hoisted(() => ({
    prisma: {
        $transaction: vi.fn(),
        activity: {
            findMany: vi.fn(),
        },
    },
}));

vi.mock("@/lib/db", () => dbMock);

import { scrubActivitySensitiveData, scrubExpiredActivities } from "@/lib/scrub";

interface FakeActivityRow {
    id: string;
    scrubbedAt: Date | null;
}

function createTx(options: {
    activityReads: FakeActivityRow[];
    updateCount: number;
    currentAfterRace?: FakeActivityRow;
}) {
    const reads = [...options.activityReads];

    const tx = {
        activity: {
            findUnique: vi.fn(async () => {
                if (reads.length > 1) {
                    return reads.shift()!;
                }
                return reads[0] ?? null;
            }),
            updateMany: vi.fn(async () => ({ count: options.updateCount })),
        },
        participant: {
            updateMany: vi.fn(async () => ({ count: 1 })),
        },
    };

    if (options.currentAfterRace) {
        // 第一次读到未擦除，updateMany 并发落空后重新读取已有擦除时间
        tx.activity.findUnique
            .mockResolvedValueOnce({ id: "act", scrubbedAt: null })
            .mockResolvedValueOnce(options.currentAfterRace);
    }

    return tx;
}

function useTransaction(tx: unknown) {
    dbMock.prisma.$transaction.mockImplementation(
        async (callback: (client: unknown) => Promise<unknown>) =>
            callback(tx)
    );
}

describe("scrubActivitySensitiveData", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it("首次擦除写入 scrubbedAt 并清空四项敏感字段", async () => {
        vi.useFakeTimers();
        const now = new Date("2026-12-01T00:00:00.000Z");
        vi.setSystemTime(now);

        const tx = createTx({
            activityReads: [{ id: "act-1", scrubbedAt: null }],
            updateCount: 1,
        });
        useTransaction(tx);

        const result = await scrubActivitySensitiveData("act-1");

        expect(result).toEqual({ scrubbedAt: now, alreadyScrubbed: false });
        expect(tx.activity.updateMany).toHaveBeenCalledWith({
            where: { id: "act-1", scrubbedAt: null },
            data: { scrubbedAt: now },
        });
        expect(tx.participant.updateMany).toHaveBeenCalledWith({
            where: { activityId: "act-1" },
            data: {
                realName: null,
                phone: null,
                address: null,
                socialAccount: null,
            },
        });
    });

    it("已擦除时返回原时间并标记 alreadyScrubbed，且不再更新参与者", async () => {
        const existing = new Date("2026-11-01T08:30:00.000Z");
        const tx = createTx({
            activityReads: [{ id: "act-2", scrubbedAt: existing }],
            updateCount: 1,
        });
        useTransaction(tx);

        const result = await scrubActivitySensitiveData("act-2");

        expect(result).toEqual({
            scrubbedAt: existing,
            alreadyScrubbed: true,
        });
        expect(tx.activity.updateMany).not.toHaveBeenCalled();
        expect(tx.participant.updateMany).not.toHaveBeenCalled();
    });

    it("并发更新落空时重新读取并标记 alreadyScrubbed", async () => {
        const existing = new Date("2026-11-02T09:00:00.000Z");
        const tx = createTx({
            activityReads: [{ id: "act-3", scrubbedAt: null }],
            updateCount: 0,
            currentAfterRace: { id: "act-3", scrubbedAt: existing },
        });
        useTransaction(tx);

        const result = await scrubActivitySensitiveData("act-3");

        expect(result).toEqual({
            scrubbedAt: existing,
            alreadyScrubbed: true,
        });
        expect(tx.participant.updateMany).not.toHaveBeenCalled();
    });
});

describe("scrubExpiredActivities", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("按 30 天截止线查询并只统计本轮真正擦除的活动", async () => {
        const now = new Date("2026-12-01T12:00:00.000Z");
        const cutoff = new Date(now.getTime() - 30 * 86_400_000);
        const existing = new Date("2026-10-01T00:00:00.000Z");
        const raced = new Date("2026-10-02T00:00:00.000Z");

        dbMock.prisma.activity.findMany.mockResolvedValue([
            { id: "fresh" },
            { id: "already" },
            { id: "raced" },
        ]);

        const state: Record<
            string,
            { reads: (FakeActivityRow | null)[]; updateCount: number }
        > = {
            fresh: {
                reads: [{ id: "fresh", scrubbedAt: null }],
                updateCount: 1,
            },
            already: {
                reads: [{ id: "already", scrubbedAt: existing }],
                updateCount: 0,
            },
            // 第一次读到未擦除，更新落空，再次读到其他请求写入的时间
            raced: {
                reads: [
                    { id: "raced", scrubbedAt: null },
                    { id: "raced", scrubbedAt: raced },
                ],
                updateCount: 0,
            },
        };

        dbMock.prisma.$transaction.mockImplementation(
            async (callback: (client: unknown) => Promise<unknown>) => {
                const tx = {
                    activity: {
                        findUnique: vi.fn(
                            async ({ where }: { where: { id: string } }) => {
                                const entry = state[where.id];
                                return entry.reads.length > 1
                                    ? entry.reads.shift()!
                                    : (entry.reads[0] ?? null);
                            }
                        ),
                        updateMany: vi.fn(
                            async ({ where }: { where: { id: string } }) => ({
                                count: state[where.id].updateCount,
                            })
                        ),
                    },
                    participant: {
                        updateMany: vi.fn(async () => ({ count: 0 })),
                    },
                };

                return callback(tx);
            }
        );

        const result = await scrubExpiredActivities(30, now);

        expect(dbMock.prisma.activity.findMany).toHaveBeenCalledWith({
            where: {
                scrubbedAt: null,
                deadline: { lt: cutoff },
            },
            select: { id: true },
            orderBy: { deadline: "asc" },
        });
        expect(result).toEqual({
            scrubbedCount: 1,
            activityIds: ["fresh"],
        });
    });

    it("单条活动抛错时记录错误并继续擦除其余活动", async () => {
        const now = new Date("2026-12-01T12:00:00.000Z");
        const consoleError = vi
            .spyOn(console, "error")
            .mockImplementation(() => {});

        dbMock.prisma.activity.findMany.mockResolvedValue([
            { id: "first" },
            { id: "boom" },
            { id: "last" },
        ]);

        dbMock.prisma.$transaction.mockImplementation(
            async (callback: (client: unknown) => Promise<unknown>) => {
                const tx = {
                    activity: {
                        findUnique: vi.fn(
                            async ({ where }: { where: { id: string } }) => {
                                if (where.id === "boom") {
                                    throw new Error("活动在间隙被删除");
                                }

                                return { id: where.id, scrubbedAt: null };
                            }
                        ),
                        updateMany: vi.fn(async () => ({ count: 1 })),
                    },
                    participant: {
                        updateMany: vi.fn(async () => ({ count: 1 })),
                    },
                };

                return callback(tx);
            }
        );

        const result = await scrubExpiredActivities(30, now);

        expect(result).toEqual({
            scrubbedCount: 2,
            activityIds: ["first", "last"],
        });
        expect(consoleError).toHaveBeenCalledWith(
            expect.stringContaining("boom"),
            expect.any(Error)
        );

        consoleError.mockRestore();
    });
});
