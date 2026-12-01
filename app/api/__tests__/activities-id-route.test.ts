import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const dbMock = vi.hoisted(() => {
    const tx = {
        activity: {
            updateMany: vi.fn(),
            update: vi.fn(),
        },
    };

    return {
        tx,
        prisma: {
            activity: {
                findUnique: vi.fn(),
                updateMany: vi.fn(),
            },
            $transaction: vi.fn(),
        },
    };
});

vi.mock("@/lib/db", () => dbMock);

import { PATCH } from "@/app/api/activities/[id]/route";

const ADMIN_KEY = "Adm1nKeyForDeleteTests01";
const ACTIVITY_ID = "act_test";
const ACTIVITY_LOCK = {
    where: { id: ACTIVITY_ID, status: "OPEN", scrubbedAt: null },
    data: { scrubbedAt: null },
};

const UPDATED_ACTIVITY = {
    id: ACTIVITY_ID,
    name: "测试活动",
    description: null,
    status: "OPEN",
    deadline: new Date("2026-12-25T00:00:00.000Z"),
    scrubbedAt: null,
    createdAt: new Date("2026-12-01T00:00:00.000Z"),
};

function patchRequest(body: unknown, headers: Record<string, string> = {}) {
    return new NextRequest("http://localhost/api/activities/act_test", {
        method: "PATCH",
        headers: { "content-type": "application/json", ...headers },
        body: JSON.stringify(body),
    });
}

function params(id = "act_test") {
    return { params: Promise.resolve({ id }) };
}

function activity(overrides: {
    status?: "OPEN" | "MATCHED" | "REVEALED";
    scrubbedAt?: Date | null;
    adminKey?: string;
} = {}) {
    return {
        id: ACTIVITY_ID,
        adminKey: overrides.adminKey ?? ADMIN_KEY,
        status: overrides.status ?? "OPEN",
        scrubbedAt: overrides.scrubbedAt ?? null,
    };
}

function useTransaction() {
    dbMock.prisma.$transaction.mockImplementation(
        async (callback: (client: typeof dbMock.tx) => Promise<unknown>) =>
            callback(dbMock.tx)
    );
}

describe("PATCH /api/activities/[id] 状态与冻结规则", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        useTransaction();
        dbMock.tx.activity.updateMany.mockResolvedValue({ count: 1 });
        dbMock.tx.activity.update.mockResolvedValue(UPDATED_ACTIVITY);
        dbMock.prisma.activity.updateMany.mockResolvedValue({ count: 1 });
    });

    it("OPEN 状态先锁 Activity 再修改描述并 trim", async () => {
        dbMock.prisma.activity.findUnique.mockResolvedValue(activity());

        const response = await PATCH(
            patchRequest(
                { description: "  新备注  " },
                { "x-admin-key": ADMIN_KEY }
            ),
            params()
        );

        expect(response.status).toBe(200);
        expect(dbMock.tx.activity.updateMany).toHaveBeenCalledWith(
            ACTIVITY_LOCK
        );
        expect(dbMock.tx.activity.update).toHaveBeenCalledWith(
            expect.objectContaining({
                where: { id: ACTIVITY_ID },
                data: { description: "新备注" },
            })
        );

        const lockOrder =
            dbMock.tx.activity.updateMany.mock.invocationCallOrder[0];
        const writeOrder = dbMock.tx.activity.update.mock.invocationCallOrder[0];

        expect(writeOrder).toBeGreaterThan(lockOrder);
    });

    it("MATCHED 状态修改截止时间返回 403", async () => {
        dbMock.prisma.activity.findUnique.mockResolvedValue(
            activity({ status: "MATCHED" })
        );

        const response = await PATCH(
            patchRequest(
                { deadline: "2026-12-31T00:00:00.000Z" },
                { "x-admin-key": ADMIN_KEY }
            ),
            params()
        );

        expect(response.status).toBe(403);
        expect(dbMock.prisma.$transaction).not.toHaveBeenCalled();
        expect(dbMock.tx.activity.update).not.toHaveBeenCalled();
    });

    it("OPEN 状态并发抽选/擦除导致行锁落空时返回 403 且不写入", async () => {
        dbMock.prisma.activity.findUnique.mockResolvedValue(activity());
        dbMock.tx.activity.updateMany.mockResolvedValue({ count: 0 });

        const response = await PATCH(
            patchRequest({ deadline: "2026-12-31" }, { "x-admin-key": ADMIN_KEY }),
            params()
        );

        expect(response.status).toBe(403);
        expect(dbMock.tx.activity.update).not.toHaveBeenCalled();
    });

    it("MATCHED 状态条件流转为 REVEALED", async () => {
        dbMock.prisma.activity.findUnique
            .mockResolvedValueOnce(activity({ status: "MATCHED" }))
            .mockResolvedValueOnce({
                ...UPDATED_ACTIVITY,
                status: "REVEALED",
            });

        const response = await PATCH(
            patchRequest({ status: "REVEALED" }, { "x-admin-key": ADMIN_KEY }),
            params()
        );

        expect(response.status).toBe(200);
        expect(dbMock.prisma.activity.updateMany).toHaveBeenCalledWith({
            where: { id: ACTIVITY_ID, status: "MATCHED" },
            data: { status: "REVEALED" },
        });
    });

    it("已擦除的 MATCHED 活动仍可流转为 REVEALED", async () => {
        dbMock.prisma.activity.findUnique
            .mockResolvedValueOnce(
                activity({ status: "MATCHED", scrubbedAt: new Date() })
            )
            .mockResolvedValueOnce({
                ...UPDATED_ACTIVITY,
                status: "REVEALED",
                scrubbedAt: new Date(),
            });

        const response = await PATCH(
            patchRequest({ status: "REVEALED" }, { "x-admin-key": ADMIN_KEY }),
            params()
        );

        expect(response.status).toBe(200);
        expect(dbMock.prisma.activity.updateMany).toHaveBeenCalledWith({
            where: { id: ACTIVITY_ID, status: "MATCHED" },
            data: { status: "REVEALED" },
        });
    });

    it("状态流转条件落空（并发已揭晓）时返回 409 而非 500", async () => {
        dbMock.prisma.activity.findUnique.mockResolvedValue(
            activity({ status: "MATCHED" })
        );
        dbMock.prisma.activity.updateMany.mockResolvedValue({ count: 0 });

        const response = await PATCH(
            patchRequest({ status: "REVEALED" }, { "x-admin-key": ADMIN_KEY }),
            params()
        );

        expect(response.status).toBe(409);
    });

    it("OPEN 状态直接流转为 REVEALED 返回 400", async () => {
        dbMock.prisma.activity.findUnique.mockResolvedValue(activity());

        const response = await PATCH(
            patchRequest({ status: "REVEALED" }, { "x-admin-key": ADMIN_KEY }),
            params()
        );

        expect(response.status).toBe(400);
        expect(dbMock.prisma.activity.updateMany).not.toHaveBeenCalled();
    });

    it("Admin Key 错误返回 403", async () => {
        dbMock.prisma.activity.findUnique.mockResolvedValue(activity());

        const response = await PATCH(
            patchRequest({ description: "新备注" }, { "x-admin-key": "wrong" }),
            params()
        );

        expect(response.status).toBe(403);
        expect(dbMock.prisma.$transaction).not.toHaveBeenCalled();
    });
});
