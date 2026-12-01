import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const dbMock = vi.hoisted(() => ({
    prisma: {
        participant: {
            findUnique: vi.fn(),
            delete: vi.fn(),
        },
    },
}));

vi.mock("@/lib/db", () => dbMock);

import { DELETE } from "@/app/api/participants/[id]/route";

const ADMIN_KEY = "Adm1nKeyForDeleteTests01";
const PARTICIPANT_KEY = "Part1c1pantKeyForTests01";

function deleteRequest(headers: Record<string, string> = {}) {
    return new NextRequest("http://localhost/api/participants/par_test", {
        method: "DELETE",
        headers,
    });
}

function params(id = "par_test") {
    return { params: Promise.resolve({ id }) };
}

function participant(overrides: {
    status?: "OPEN" | "MATCHED" | "REVEALED";
    scrubbedAt?: Date | null;
    adminKey?: string;
} = {}) {
    return {
        id: PARTICIPANT_KEY,
        activityId: "act_test",
        activity: {
            adminKey: overrides.adminKey ?? ADMIN_KEY,
            status: overrides.status ?? "OPEN",
            scrubbedAt: overrides.scrubbedAt ?? null,
        },
    };
}

describe("DELETE /api/participants/[id] 鉴权顺序", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        dbMock.prisma.participant.delete.mockResolvedValue({});
    });

    it("两个 Header 都缺失时直接返回 401，且不查询参与者", async () => {
        const response = await DELETE(deleteRequest(), params());

        expect(response.status).toBe(401);
        expect(dbMock.prisma.participant.findUnique).not.toHaveBeenCalled();
    });

    it("Admin Key 错误时返回 403", async () => {
        dbMock.prisma.participant.findUnique.mockResolvedValue(participant());

        const response = await DELETE(
            deleteRequest({ "x-admin-key": "wrong-admin-key" }),
            params()
        );

        expect(response.status).toBe(403);
        expect(dbMock.prisma.participant.delete).not.toHaveBeenCalled();
    });

    it("正确的 Admin Key 可以移除参与者", async () => {
        dbMock.prisma.participant.findUnique.mockResolvedValue(participant());

        const response = await DELETE(
            deleteRequest({ "x-admin-key": `adm_${ADMIN_KEY}` }),
            params()
        );

        expect(response.status).toBe(200);
        expect(dbMock.prisma.participant.delete).toHaveBeenCalledWith({
            where: { id: PARTICIPANT_KEY },
        });
    });

    it("正确的 Participant Key 可以自主退出", async () => {
        dbMock.prisma.participant.findUnique.mockResolvedValue(participant());

        const response = await DELETE(
            deleteRequest({ "x-participant-key": PARTICIPANT_KEY }),
            params()
        );

        expect(response.status).toBe(200);
        expect(dbMock.prisma.participant.delete).toHaveBeenCalled();
    });

    it("活动已抽选时返回 403", async () => {
        dbMock.prisma.participant.findUnique.mockResolvedValue(
            participant({ status: "MATCHED" })
        );

        const response = await DELETE(
            deleteRequest({ "x-admin-key": ADMIN_KEY }),
            params()
        );

        expect(response.status).toBe(403);
        expect(dbMock.prisma.participant.delete).not.toHaveBeenCalled();
    });

    it("活动已擦除时返回 403", async () => {
        dbMock.prisma.participant.findUnique.mockResolvedValue(
            participant({ scrubbedAt: new Date() })
        );

        const response = await DELETE(
            deleteRequest({ "x-admin-key": ADMIN_KEY }),
            params()
        );

        expect(response.status).toBe(403);
        expect(dbMock.prisma.participant.delete).not.toHaveBeenCalled();
    });
});
