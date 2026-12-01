import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const dbMock = vi.hoisted(() => ({
    prisma: {
        activity: {
            findUnique: vi.fn(),
        },
    },
}));

const performMatchingMock = vi.hoisted(() => vi.fn());

vi.mock("@/lib/db", () => dbMock);
vi.mock("@/lib/matching", async (importOriginal) => {
    const actual = await importOriginal<typeof import("@/lib/matching")>();

    return {
        ...actual,
        performMatching: performMatchingMock,
    };
});

import { Prisma } from "@/lib/generated/prisma/client";
import { MatchingError } from "@/lib/matching";
import { POST } from "@/app/api/activities/[id]/match/route";

const ADMIN_KEY = "Adm1nKeyForDeleteTests01";

function matchRequest(headers: Record<string, string> = {}) {
    return new NextRequest("http://localhost/api/activities/act_test/match", {
        method: "POST",
        headers,
    });
}

function params(id = "act_test") {
    return { params: Promise.resolve({ id }) };
}

function activity(overrides: {
    status?: "OPEN" | "MATCHED" | "REVEALED";
    scrubbedAt?: Date | null;
    adminKey?: string;
    participants?: string[];
} = {}) {
    return {
        id: "act_test",
        adminKey: overrides.adminKey ?? ADMIN_KEY,
        status: overrides.status ?? "OPEN",
        scrubbedAt: overrides.scrubbedAt ?? null,
        participants: (overrides.participants ?? ["p1", "p2"]).map((id) => ({
            id,
        })),
    };
}

describe("POST /api/activities/[id]/match 鉴权与前置校验", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        performMatchingMock.mockResolvedValue(true);
    });

    it("缺少 Admin Key 时返回 401 且不查询活动", async () => {
        const response = await POST(matchRequest(), params());

        expect(response.status).toBe(401);
        expect(dbMock.prisma.activity.findUnique).not.toHaveBeenCalled();
    });

    it("Admin Key 错误时返回 403", async () => {
        dbMock.prisma.activity.findUnique.mockResolvedValue(activity());

        const response = await POST(
            matchRequest({ "x-admin-key": "wrong-key" }),
            params()
        );

        expect(response.status).toBe(403);
        expect(performMatchingMock).not.toHaveBeenCalled();
    });

    it("活动不存在时返回 404", async () => {
        dbMock.prisma.activity.findUnique.mockResolvedValue(null);

        const response = await POST(
            matchRequest({ "x-admin-key": ADMIN_KEY }),
            params()
        );

        expect(response.status).toBe(404);
        expect(performMatchingMock).not.toHaveBeenCalled();
    });

    it("活动已擦除时返回 403", async () => {
        dbMock.prisma.activity.findUnique.mockResolvedValue(
            activity({ scrubbedAt: new Date() })
        );

        const response = await POST(
            matchRequest({ "x-admin-key": ADMIN_KEY }),
            params()
        );

        expect(response.status).toBe(403);
        expect(performMatchingMock).not.toHaveBeenCalled();
    });

    it.each(["MATCHED", "REVEALED"] as const)(
        "活动状态为 %s 时返回 400",
        async (status) => {
            dbMock.prisma.activity.findUnique.mockResolvedValue(
                activity({ status })
            );

            const response = await POST(
                matchRequest({ "x-admin-key": ADMIN_KEY }),
                params()
            );

            expect(response.status).toBe(400);
            expect(performMatchingMock).not.toHaveBeenCalled();
        }
    );

    it("参与人数不足 2 人时返回 400", async () => {
        dbMock.prisma.activity.findUnique.mockResolvedValue(
            activity({ participants: ["p1"] })
        );

        const response = await POST(
            matchRequest({ "x-admin-key": ADMIN_KEY }),
            params()
        );

        expect(response.status).toBe(400);
        expect(performMatchingMock).not.toHaveBeenCalled();
    });

    it("抽选成功时返回 200", async () => {
        dbMock.prisma.activity.findUnique.mockResolvedValue(activity());

        const response = await POST(
            matchRequest({ "x-admin-key": ADMIN_KEY }),
            params()
        );
        const body = (await response.json()) as {
            success: boolean;
            data: { status: string };
        };

        expect(response.status).toBe(200);
        expect(performMatchingMock).toHaveBeenCalledWith("act_test");
        expect(body.success).toBe(true);
        expect(body.data.status).toBe("MATCHED");
    });
});

describe("POST /api/activities/[id]/match 并发错误映射", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        dbMock.prisma.activity.findUnique.mockResolvedValue(activity());
    });

    it("performMatching 抛 ACTIVITY_NOT_OPEN 时映射为 409", async () => {
        performMatchingMock.mockRejectedValue(
            new MatchingError("ACTIVITY_NOT_OPEN", "not open")
        );

        const response = await POST(
            matchRequest({ "x-admin-key": ADMIN_KEY }),
            params()
        );

        expect(response.status).toBe(409);
    });

    it("performMatching 抛 ACTIVITY_SCRUBBED 时映射为 403", async () => {
        performMatchingMock.mockRejectedValue(
            new MatchingError("ACTIVITY_SCRUBBED", "scrubbed")
        );

        const response = await POST(
            matchRequest({ "x-admin-key": ADMIN_KEY }),
            params()
        );

        expect(response.status).toBe(403);
    });

    it.each(["P2025", "P2034", "P2028", "P2002"] as const)(
        "Prisma %s 并发/事务错误映射为 409 而非 500",
        async (code) => {
            performMatchingMock.mockRejectedValue(
                new Prisma.PrismaClientKnownRequestError("transaction failed", {
                    code,
                    clientVersion: "7.10.1",
                })
            );

            const response = await POST(
                matchRequest({ "x-admin-key": ADMIN_KEY }),
                params()
            );
            const body = (await response.json()) as { error: string };

            expect(response.status).toBe(409);
            expect(body.error).toContain("抽选请求繁忙或状态已变化");
        }
    );

    it("未知异常仍返回 500", async () => {
        performMatchingMock.mockRejectedValue(new Error("boom"));

        const response = await POST(
            matchRequest({ "x-admin-key": ADMIN_KEY }),
            params()
        );

        expect(response.status).toBe(500);
    });
});
