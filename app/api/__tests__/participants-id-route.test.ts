import { NextRequest } from "next/server";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const dbMock = vi.hoisted(() => {
    const tx = {
        activity: {
            updateMany: vi.fn(),
        },
        participant: {
            updateMany: vi.fn(),
            deleteMany: vi.fn(),
        },
    };

    return {
        tx,
        prisma: {
            participant: {
                findUnique: vi.fn(),
            },
            $transaction: vi.fn(),
        },
    };
});

vi.mock("@/lib/db", () => dbMock);

import { Prisma } from "@/lib/generated/prisma/client";
import { DELETE, PUT } from "@/app/api/participants/[id]/route";

const ADMIN_KEY = "Adm1nKeyForDeleteTests01";
const PARTICIPANT_KEY = "Part1c1pantKeyForTests01";
const ACTIVITY_ID = "act_test";
const { ENCRYPTION_KEY: ORIGINAL_ENCRYPTION_KEY } = process.env;

beforeEach(() => {
    // 单测不加载 .env，PUT 路径需要可用的加密密钥
    process.env.ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");
});

afterAll(() => {
    if (ORIGINAL_ENCRYPTION_KEY === undefined) {
        delete process.env.ENCRYPTION_KEY;
    } else {
        process.env.ENCRYPTION_KEY = ORIGINAL_ENCRYPTION_KEY;
    }
});

const ACTIVITY_LOCK = {
    where: { id: ACTIVITY_ID, status: "OPEN", scrubbedAt: null },
    data: { scrubbedAt: null },
};

const OPEN_ACTIVITY_GUARD = {
    activity: { status: "OPEN", scrubbedAt: null },
};

function useTransaction() {
    dbMock.prisma.$transaction.mockImplementation(
        async (callback: (client: typeof dbMock.tx) => Promise<unknown>) =>
            callback(dbMock.tx)
    );
}

function deleteRequest(headers: Record<string, string> = {}) {
    return new NextRequest("http://localhost/api/participants/par_test", {
        method: "DELETE",
        headers,
    });
}

function putRequest(body: unknown, headers: Record<string, string> = {}) {
    return new NextRequest("http://localhost/api/participants/par_test", {
        method: "PUT",
        headers: { "content-type": "application/json", ...headers },
        body: JSON.stringify(body),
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
        activityId: ACTIVITY_ID,
        nickname: "圣诞老人",
        activity: {
            adminKey: overrides.adminKey ?? ADMIN_KEY,
            status: overrides.status ?? "OPEN",
            scrubbedAt: overrides.scrubbedAt ?? null,
        },
    };
}

const validProfile = {
    nickname: "圣诞老人",
    realName: "张三",
    phone: "00000000000",
    address: "北极 1 号",
    noteToSanta: "想要一本推理小说",
    socialAccount: "",
    noteToTarget: "",
};

describe("DELETE /api/participants/[id] 鉴权顺序", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        useTransaction();
        dbMock.tx.activity.updateMany.mockResolvedValue({ count: 1 });
        dbMock.tx.participant.deleteMany.mockResolvedValue({ count: 1 });
    });

    it("两个 Header 都缺失时直接返回 401，且不查询参与者", async () => {
        const response = await DELETE(deleteRequest(), params());

        expect(response.status).toBe(401);
        expect(dbMock.prisma.participant.findUnique).not.toHaveBeenCalled();
        expect(dbMock.prisma.$transaction).not.toHaveBeenCalled();
    });

    it("Admin Key 错误时返回 403", async () => {
        dbMock.prisma.participant.findUnique.mockResolvedValue(participant());

        const response = await DELETE(
            deleteRequest({ "x-admin-key": "wrong-admin-key" }),
            params()
        );

        expect(response.status).toBe(403);
        expect(dbMock.prisma.$transaction).not.toHaveBeenCalled();
        expect(dbMock.tx.participant.deleteMany).not.toHaveBeenCalled();
    });

    it("正确的 Admin Key 可以移除参与者", async () => {
        dbMock.prisma.participant.findUnique.mockResolvedValue(participant());

        const response = await DELETE(
            deleteRequest({ "x-admin-key": `adm_${ADMIN_KEY}` }),
            params()
        );

        expect(response.status).toBe(200);
        expect(dbMock.tx.activity.updateMany).toHaveBeenCalledWith(
            ACTIVITY_LOCK
        );
        expect(dbMock.tx.participant.deleteMany).toHaveBeenCalledWith({
            where: { id: PARTICIPANT_KEY, ...OPEN_ACTIVITY_GUARD },
        });
    });

    it("正确的 Participant Key 可以自主退出", async () => {
        dbMock.prisma.participant.findUnique.mockResolvedValue(participant());

        const response = await DELETE(
            deleteRequest({ "x-participant-key": PARTICIPANT_KEY }),
            params()
        );

        expect(response.status).toBe(200);
        expect(dbMock.tx.activity.updateMany).toHaveBeenCalledWith(
            ACTIVITY_LOCK
        );
        expect(dbMock.tx.participant.deleteMany).toHaveBeenCalledWith({
            where: { id: PARTICIPANT_KEY, ...OPEN_ACTIVITY_GUARD },
        });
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
        expect(dbMock.prisma.$transaction).not.toHaveBeenCalled();
        expect(dbMock.tx.participant.deleteMany).not.toHaveBeenCalled();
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
        expect(dbMock.prisma.$transaction).not.toHaveBeenCalled();
        expect(dbMock.tx.participant.deleteMany).not.toHaveBeenCalled();
    });

    it("鉴权后 Activity 行锁落空时返回 403 且不删除参与者", async () => {
        dbMock.prisma.participant.findUnique.mockResolvedValue(participant());
        dbMock.tx.activity.updateMany.mockResolvedValue({ count: 0 });

        const response = await DELETE(
            deleteRequest({ "x-participant-key": PARTICIPANT_KEY }),
            params()
        );
        const body = (await response.json()) as { error: string };

        expect(response.status).toBe(403);
        expect(body.error).toContain("无法移除参与者");
        expect(dbMock.tx.participant.deleteMany).not.toHaveBeenCalled();
    });

    it("删除时参与者条件落空返回 403", async () => {
        dbMock.prisma.participant.findUnique.mockResolvedValue(participant());
        dbMock.tx.participant.deleteMany.mockResolvedValue({ count: 0 });

        const response = await DELETE(
            deleteRequest({ "x-participant-key": PARTICIPANT_KEY }),
            params()
        );

        expect(response.status).toBe(403);
        const body = (await response.json()) as { error: string };
        expect(body.error).toContain("无法移除参与者");
    });

    it("先锁 Activity 再删除参与者", async () => {
        dbMock.prisma.participant.findUnique.mockResolvedValue(participant());

        await DELETE(
            deleteRequest({ "x-participant-key": PARTICIPANT_KEY }),
            params()
        );

        const lockOrder =
            dbMock.tx.activity.updateMany.mock.invocationCallOrder[0];
        const deleteOrder =
            dbMock.tx.participant.deleteMany.mock.invocationCallOrder[0];

        expect(deleteOrder).toBeGreaterThan(lockOrder);
    });
});

describe("PUT /api/participants/[id] 状态守卫", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        useTransaction();
        dbMock.tx.activity.updateMany.mockResolvedValue({ count: 1 });
        dbMock.tx.participant.updateMany.mockResolvedValue({ count: 1 });
    });

    it("缺少 Participant Key 时返回 401", async () => {
        const response = await PUT(putRequest(validProfile), params());

        expect(response.status).toBe(401);
        expect(dbMock.prisma.participant.findUnique).not.toHaveBeenCalled();
        expect(dbMock.prisma.$transaction).not.toHaveBeenCalled();
    });

    it("Participant Key 错误时返回 403", async () => {
        dbMock.prisma.participant.findUnique.mockResolvedValue(participant());

        const response = await PUT(
            putRequest(validProfile, { "x-participant-key": "wrong-key" }),
            params()
        );

        expect(response.status).toBe(403);
        expect(dbMock.prisma.$transaction).not.toHaveBeenCalled();
        expect(dbMock.tx.participant.updateMany).not.toHaveBeenCalled();
    });

    it("OPEN 且未擦除时先锁 Activity 再更新资料", async () => {
        dbMock.prisma.participant.findUnique.mockResolvedValue(participant());

        const response = await PUT(
            putRequest(validProfile, { "x-participant-key": PARTICIPANT_KEY }),
            params()
        );

        expect(response.status).toBe(200);
        expect(dbMock.tx.activity.updateMany).toHaveBeenCalledWith(
            ACTIVITY_LOCK
        );
        expect(dbMock.tx.participant.updateMany).toHaveBeenCalledWith({
            where: { id: PARTICIPANT_KEY, ...OPEN_ACTIVITY_GUARD },
            data: expect.objectContaining({
                nickname: "圣诞老人",
                socialAccount: null,
                noteToSanta: "想要一本推理小说",
                noteToTarget: null,
            }),
        });

        const lockOrder =
            dbMock.tx.activity.updateMany.mock.invocationCallOrder[0];
        const updateOrder =
            dbMock.tx.participant.updateMany.mock.invocationCallOrder[0];

        expect(updateOrder).toBeGreaterThan(lockOrder);
    });

    it("活动已抽选时返回 403 且不写入", async () => {
        dbMock.prisma.participant.findUnique.mockResolvedValue(
            participant({ status: "MATCHED" })
        );

        const response = await PUT(
            putRequest(validProfile, { "x-participant-key": PARTICIPANT_KEY }),
            params()
        );

        expect(response.status).toBe(403);
        expect(dbMock.prisma.$transaction).not.toHaveBeenCalled();
        expect(dbMock.tx.participant.updateMany).not.toHaveBeenCalled();
    });

    it("鉴权后 Activity 行锁落空时返回 403 且不写资料", async () => {
        dbMock.prisma.participant.findUnique.mockResolvedValue(participant());
        dbMock.tx.activity.updateMany.mockResolvedValue({ count: 0 });

        const response = await PUT(
            putRequest(validProfile, { "x-participant-key": PARTICIPANT_KEY }),
            params()
        );

        expect(response.status).toBe(403);
        const body = (await response.json()) as { error: string };
        expect(body.error).toContain("无法修改资料");
        expect(dbMock.tx.participant.updateMany).not.toHaveBeenCalled();
    });

    it("更新时参与者条件落空返回 403", async () => {
        dbMock.prisma.participant.findUnique.mockResolvedValue(participant());
        dbMock.tx.participant.updateMany.mockResolvedValue({ count: 0 });

        const response = await PUT(
            putRequest(validProfile, { "x-participant-key": PARTICIPANT_KEY }),
            params()
        );

        expect(response.status).toBe(403);
        const body = (await response.json()) as { error: string };
        expect(body.error).toContain("无法修改资料");
    });

    it("昵称唯一约束冲突（P2002）返回 409", async () => {
        dbMock.prisma.participant.findUnique.mockResolvedValue(participant());
        dbMock.tx.participant.updateMany.mockRejectedValue(
            new Prisma.PrismaClientKnownRequestError(
                "Unique constraint failed on the fields: (`activityId`,`nickname`)",
                { code: "P2002", clientVersion: "7.10.1" }
            )
        );

        const response = await PUT(
            putRequest(validProfile, { "x-participant-key": PARTICIPANT_KEY }),
            params()
        );

        expect(response.status).toBe(409);
    });
});
