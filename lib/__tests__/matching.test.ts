import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const dbMock = vi.hoisted(() => ({
    prisma: {
        $transaction: vi.fn(),
    },
}));

vi.mock("@/lib/db", () => dbMock);

import {
    MatchingError,
    buildGiftCircle,
    performMatching,
    validateMatches,
} from "@/lib/matching";

function participantIds(count: number): string[] {
    return Array.from(
        { length: count },
        (_, index) => `P${String(index).padStart(2, "0")}`
    );
}

describe("buildGiftCircle", () => {
    it.each([2, 3, 20])(
        "builds one valid gift circle for %i participants",
        (count) => {
            const ids = participantIds(count);
            const matches = buildGiftCircle(ids);

            expect(matches).toHaveLength(count);
            expect(matches.every((match) => match.participantId !== match.targetId)).toBe(
                true
            );
            expect(new Set(matches.map((match) => match.participantId)).size).toBe(
                count
            );
            expect(new Set(matches.map((match) => match.targetId))).toEqual(
                new Set(ids)
            );
            expect(validateMatches(matches)).toBe(true);
        }
    );

    it.each([0, 1])("throws for %i participants", (count) => {
        expect(() => buildGiftCircle(participantIds(count))).toThrow(
            /at least 2/i
        );
    });

    it("does not mutate the input array", () => {
        const ids = participantIds(5);
        const original = [...ids];

        buildGiftCircle(ids);

        expect(ids).toEqual(original);
    });
});

describe("validateMatches", () => {
    it("accepts a two-person circle", () => {
        expect(
            validateMatches([
                { participantId: "A", targetId: "B" },
                { participantId: "B", targetId: "A" },
            ])
        ).toBe(true);
    });

    it("accepts a three-person circle", () => {
        expect(
            validateMatches([
                { participantId: "A", targetId: "B" },
                { participantId: "B", targetId: "C" },
                { participantId: "C", targetId: "A" },
            ])
        ).toBe(true);
    });

    it("rejects an empty match list", () => {
        expect(validateMatches([])).toBe(false);
    });

    it("rejects a self-loop", () => {
        expect(
            validateMatches([
                { participantId: "A", targetId: "A" },
                { participantId: "B", targetId: "C" },
                { participantId: "C", targetId: "B" },
            ])
        ).toBe(false);
    });

    it("rejects two disconnected cycles", () => {
        expect(
            validateMatches([
                { participantId: "A", targetId: "B" },
                { participantId: "B", targetId: "A" },
                { participantId: "C", targetId: "D" },
                { participantId: "D", targetId: "C" },
            ])
        ).toBe(false);
    });

    it("rejects duplicate participants", () => {
        expect(
            validateMatches([
                { participantId: "A", targetId: "B" },
                { participantId: "A", targetId: "C" },
                { participantId: "C", targetId: "A" },
            ])
        ).toBe(false);
    });

    it("rejects a chain that does not close", () => {
        expect(
            validateMatches([
                { participantId: "A", targetId: "B" },
                { participantId: "B", targetId: "C" },
                { participantId: "C", targetId: "D" },
            ])
        ).toBe(false);
    });
});

interface MatchingTx {
    activity: {
        updateMany: ReturnType<typeof vi.fn>;
        findUnique: ReturnType<typeof vi.fn>;
    };
    participant: {
        update: ReturnType<typeof vi.fn>;
    };
}

function createTx(): MatchingTx {
    return {
        activity: {
            updateMany: vi.fn(),
            findUnique: vi.fn(),
        },
        participant: {
            update: vi.fn(async () => ({ id: "updated" })),
        },
    };
}

function useTransaction(tx: MatchingTx) {
    dbMock.prisma.$transaction.mockImplementation(
        async (callback: (client: MatchingTx) => Promise<unknown>) =>
            callback(tx)
    );
}

function assertSingleGiftCircle(tx: MatchingTx, ids: string[]) {
    const updates = tx.participant.update.mock.calls.map((call) => {
        const args = call[0] as {
            where: { id: string };
            data: { targetId: string };
        };
        return args;
    });

    expect(updates).toHaveLength(ids.length);

    const targetById = new Map<string, string>();

    for (const update of updates) {
        expect(ids).toContain(update.where.id);
        expect(ids).toContain(update.data.targetId);
        expect(update.data.targetId).not.toBe(update.where.id);
        expect(targetById.has(update.where.id)).toBe(false);
        targetById.set(update.where.id, update.data.targetId);
    }

    expect(targetById.size).toBe(ids.length);
    expect(new Set(targetById.values()).size).toBe(ids.length);

    // 独立于生产 validateMatches 再走一圈，确认写入的是覆盖全员且闭合的单环
    const start = ids[0];
    let current = start;
    const visited = new Set<string>([start]);

    for (let step = 0; step < ids.length; step++) {
        const next = targetById.get(current);

        if (!next) {
            throw new Error(`Missing targetId for participant ${current}`);
        }

        current = next;

        if (current === start) {
            expect(step).toBe(ids.length - 1);
            expect(visited.size).toBe(ids.length);
            return;
        }

        expect(visited.has(current)).toBe(false);
        visited.add(current);
    }

    throw new Error("Matching did not close into a single circle");
}

async function captureMatchingError(activityId: string): Promise<MatchingError> {
    try {
        await performMatching(activityId);
    } catch (error) {
        expect(error).toBeInstanceOf(MatchingError);
        return error as MatchingError;
    }

    throw new Error("expected performMatching to throw");
}

describe("performMatching 事务", () => {
    let consoleErrorSpy: { mockRestore: () => void };

    beforeEach(() => {
        vi.clearAllMocks();
        consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    });

    afterEach(() => {
        consoleErrorSpy.mockRestore();
    });

    it("OPEN 活动先条件抢占再为每位参与者写入合法单环 targetId", async () => {
        const tx = createTx();
        const ids = ["P01", "P02", "P03"];

        tx.activity.updateMany.mockResolvedValue({ count: 1 });
        tx.activity.findUnique.mockResolvedValue({
            id: "act_test",
            participants: ids.map((id) => ({ id })),
        });
        useTransaction(tx);

        await expect(performMatching("act_test")).resolves.toBe(true);

        expect(dbMock.prisma.$transaction).toHaveBeenCalledTimes(1);
        expect(tx.activity.updateMany).toHaveBeenCalledWith({
            where: { id: "act_test", status: "OPEN", scrubbedAt: null },
            data: { status: "MATCHED" },
        });
        expect(tx.activity.findUnique).toHaveBeenCalledWith({
            where: { id: "act_test" },
            include: { participants: { select: { id: true } } },
        });

        const claimOrder = tx.activity.updateMany.mock.invocationCallOrder[0];
        const updateOrders = tx.participant.update.mock.invocationCallOrder;

        expect(updateOrders).toHaveLength(ids.length);
        expect(Math.min(...updateOrders)).toBeGreaterThan(claimOrder);

        assertSingleGiftCircle(tx, ids);
    });

    it("活动不存在时抛 ACTIVITY_NOT_FOUND 且不写入 targetId", async () => {
        const tx = createTx();

        tx.activity.updateMany.mockResolvedValue({ count: 0 });
        tx.activity.findUnique.mockResolvedValue(null);
        useTransaction(tx);

        const error = await captureMatchingError("missing");

        expect(error.code).toBe("ACTIVITY_NOT_FOUND");
        expect(tx.activity.updateMany).toHaveBeenCalledWith({
            where: { id: "missing", status: "OPEN", scrubbedAt: null },
            data: { status: "MATCHED" },
        });
        expect(tx.participant.update).not.toHaveBeenCalled();
    });

    it("活动已擦除时抛 ACTIVITY_SCRUBBED 且不写入 targetId", async () => {
        const tx = createTx();

        tx.activity.updateMany.mockResolvedValue({ count: 0 });
        tx.activity.findUnique.mockResolvedValue({
            status: "MATCHED",
            scrubbedAt: new Date("2026-11-01T00:00:00.000Z"),
        });
        useTransaction(tx);

        const error = await captureMatchingError("act_scrubbed");

        expect(error.code).toBe("ACTIVITY_SCRUBBED");
        expect(tx.participant.update).not.toHaveBeenCalled();
    });

    it.each(["MATCHED", "REVEALED"] as const)(
        "活动当前为 %s 时抛 ACTIVITY_NOT_OPEN 且不写入 targetId",
        async (status) => {
            const tx = createTx();

            tx.activity.updateMany.mockResolvedValue({ count: 0 });
            tx.activity.findUnique.mockResolvedValue({
                status,
                scrubbedAt: null,
            });
            useTransaction(tx);

            const error = await captureMatchingError("act_not_open");

            expect(error.code).toBe("ACTIVITY_NOT_OPEN");
            expect(tx.participant.update).not.toHaveBeenCalled();
        }
    );

    it("条件抢占 count 为 0（并发抽选）时抛 ACTIVITY_NOT_OPEN 且不写入 targetId", async () => {
        const tx = createTx();

        tx.activity.updateMany.mockResolvedValue({ count: 0 });
        tx.activity.findUnique.mockResolvedValue({
            status: "OPEN",
            scrubbedAt: null,
        });
        useTransaction(tx);

        const error = await captureMatchingError("act_raced");

        expect(error.code).toBe("ACTIVITY_NOT_OPEN");
        expect(tx.participant.update).not.toHaveBeenCalled();
    });

    it.each([0, 1])(
        "参与人数为 %i 时抛 NOT_ENOUGH_PARTICIPANTS 且不写入 targetId",
        async (count) => {
            const tx = createTx();

            tx.activity.updateMany.mockResolvedValue({ count: 1 });
            tx.activity.findUnique.mockResolvedValue({
                id: "act_small",
                participants: participantIds(count).map((id) => ({ id })),
            });
            useTransaction(tx);

            const error = await captureMatchingError("act_small");

            expect(error.code).toBe("NOT_ENOUGH_PARTICIPANTS");
            expect(tx.activity.findUnique).toHaveBeenCalledWith({
                where: { id: "act_small" },
                include: { participants: { select: { id: true } } },
            });
            expect(tx.participant.update).not.toHaveBeenCalled();
        }
    );
});
