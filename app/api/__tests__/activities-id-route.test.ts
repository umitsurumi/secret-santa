import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const dbMock = vi.hoisted(() => ({
    prisma: {
        activity: {
            findUnique: vi.fn(),
            update: vi.fn(),
        },
    },
}));

vi.mock("@/lib/db", () => dbMock);

import { PATCH } from "@/app/api/activities/[id]/route";

const ADMIN_KEY = "Adm1nKeyForDeleteTests01";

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
        id: "act_test",
        adminKey: overrides.adminKey ?? ADMIN_KEY,
        status: overrides.status ?? "OPEN",
        scrubbedAt: overrides.scrubbedAt ?? null,
    };
}

describe("PATCH /api/activities/[id] 状态与冻结规则", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        dbMock.prisma.activity.update.mockResolvedValue({
            id: "act_test",
            name: "测试活动",
            description: null,
            status: "OPEN",
            deadline: new Date("2026-12-25T00:00:00.000Z"),
            scrubbedAt: null,
            createdAt: new Date("2026-12-01T00:00:00.000Z"),
        });
    });

    it("OPEN 状态可修改描述并 trim", async () => {
        dbMock.prisma.activity.findUnique.mockResolvedValue(activity());

        const response = await PATCH(
            patchRequest(
                { description: "  新备注  " },
                { "x-admin-key": ADMIN_KEY }
            ),
            params()
        );

        expect(response.status).toBe(200);
        expect(dbMock.prisma.activity.update).toHaveBeenCalledWith(
            expect.objectContaining({ data: { description: "新备注" } })
        );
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
        expect(dbMock.prisma.activity.update).not.toHaveBeenCalled();
    });

    it("MATCHED 状态可流转为 REVEALED", async () => {
        dbMock.prisma.activity.findUnique.mockResolvedValue(
            activity({ status: "MATCHED" })
        );

        const response = await PATCH(
            patchRequest({ status: "REVEALED" }, { "x-admin-key": ADMIN_KEY }),
            params()
        );

        expect(response.status).toBe(200);
        expect(dbMock.prisma.activity.update).toHaveBeenCalledWith(
            expect.objectContaining({ data: { status: "REVEALED" } })
        );
    });

    it("已擦除的 MATCHED 活动仍可流转为 REVEALED", async () => {
        dbMock.prisma.activity.findUnique.mockResolvedValue(
            activity({ status: "MATCHED", scrubbedAt: new Date() })
        );

        const response = await PATCH(
            patchRequest({ status: "REVEALED" }, { "x-admin-key": ADMIN_KEY }),
            params()
        );

        expect(response.status).toBe(200);
        expect(dbMock.prisma.activity.update).toHaveBeenCalledWith(
            expect.objectContaining({ data: { status: "REVEALED" } })
        );
    });

    it("OPEN 状态直接流转为 REVEALED 返回 400", async () => {
        dbMock.prisma.activity.findUnique.mockResolvedValue(activity());

        const response = await PATCH(
            patchRequest({ status: "REVEALED" }, { "x-admin-key": ADMIN_KEY }),
            params()
        );

        expect(response.status).toBe(400);
        expect(dbMock.prisma.activity.update).not.toHaveBeenCalled();
    });

    it("Admin Key 错误返回 403", async () => {
        dbMock.prisma.activity.findUnique.mockResolvedValue(activity());

        const response = await PATCH(
            patchRequest({ description: "新备注" }, { "x-admin-key": "wrong" }),
            params()
        );

        expect(response.status).toBe(403);
        expect(dbMock.prisma.activity.update).not.toHaveBeenCalled();
    });
});
