import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const dbMock = vi.hoisted(() => {
    const tx = {
        activity: {
            updateMany: vi.fn(),
            findUnique: vi.fn(),
        },
        participant: {
            findUnique: vi.fn(),
            create: vi.fn(),
        },
    };

    return {
        tx,
        prisma: {
            $transaction: vi.fn(),
        },
    };
});

vi.mock("@/lib/db", () => dbMock);
vi.mock("@/lib/encryption", () => ({
    encryptParticipantData: (data: {
        realName: string;
        phone: string;
        address: string;
    }) => ({
        realName: `encrypted:${data.realName}`,
        phone: `encrypted:${data.phone}`,
        address: `encrypted:${data.address}`,
    }),
}));

import { Prisma } from "@/lib/generated/prisma/client";
import { POST } from "@/app/api/participants/route";

const ACTIVITY_ID = "act_test";
const LOCK = {
    where: { id: ACTIVITY_ID, status: "OPEN", scrubbedAt: null },
    data: { scrubbedAt: null },
};

const validBody = {
    activityId: ACTIVITY_ID,
    nickname: "圣诞老人",
    realName: "张三",
    phone: "00000000000",
    address: "北极 1 号",
    noteToSanta: "想要一本推理小说",
    socialAccount: "",
    noteToTarget: "",
};

function postRequest(body: unknown) {
    return new NextRequest("http://localhost/api/participants", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: typeof body === "string" ? body : JSON.stringify(body),
    });
}

function activity(overrides: {
    status?: "OPEN" | "MATCHED" | "REVEALED";
    scrubbedAt?: Date | null;
    deadline?: Date;
} = {}) {
    return {
        id: ACTIVITY_ID,
        name: "测试活动",
        status: overrides.status ?? "OPEN",
        deadline: overrides.deadline ?? new Date(Date.now() + 86_400_000),
        scrubbedAt: overrides.scrubbedAt ?? null,
    };
}

describe("POST /api/participants 事务行锁", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        dbMock.prisma.$transaction.mockImplementation(
            async (callback: (client: typeof dbMock.tx) => Promise<unknown>) =>
                callback(dbMock.tx)
        );
        dbMock.tx.activity.updateMany.mockResolvedValue({ count: 1 });
        dbMock.tx.activity.findUnique.mockResolvedValue(activity());
        dbMock.tx.participant.findUnique.mockResolvedValue(null);
        dbMock.tx.participant.create.mockImplementation(
            async ({ data }: { data: { id: string; nickname: string } }) => ({
                id: data.id,
                nickname: data.nickname,
            })
        );
    });

    it("请求体不是合法 JSON 时返回 400 且不开启事务", async () => {
        const response = await POST(postRequest("{"));

        expect(response.status).toBe(400);
        expect(dbMock.prisma.$transaction).not.toHaveBeenCalled();
    });

    it("缺少活动 ID 时返回 400 且不开启事务", async () => {
        const response = await POST(
            postRequest({ ...validBody, activityId: "   " })
        );

        expect(response.status).toBe(400);
        expect(dbMock.prisma.$transaction).not.toHaveBeenCalled();
    });

    it("必填资料缺失时返回 400 且不开启事务", async () => {
        const response = await POST(
            postRequest({ ...validBody, phone: "   " })
        );

        expect(response.status).toBe(400);
        expect(dbMock.prisma.$transaction).not.toHaveBeenCalled();
    });

    it("事务先锁 OPEN 且未擦除的 Activity 再创建参与者", async () => {
        const response = await POST(postRequest(validBody));
        const body = (await response.json()) as {
            success: boolean;
            data: {
                participantKey: string;
                nickname: string;
                activityName: string;
            };
        };

        expect(response.status).toBe(200);
        expect(dbMock.tx.activity.updateMany).toHaveBeenCalledWith(LOCK);

        const lockOrder =
            dbMock.tx.activity.updateMany.mock.invocationCallOrder[0];
        const createOrder =
            dbMock.tx.participant.create.mock.invocationCallOrder[0];

        expect(createOrder).toBeGreaterThan(lockOrder);
        expect(dbMock.tx.participant.create).toHaveBeenCalledWith({
            data: expect.objectContaining({
                activityId: ACTIVITY_ID,
                nickname: "圣诞老人",
                socialAccount: null,
                realName: "encrypted:张三",
                phone: "encrypted:00000000000",
                address: "encrypted:北极 1 号",
                noteToSanta: "想要一本推理小说",
                noteToTarget: null,
            }),
        });
        expect(body.success).toBe(true);
        expect(body.data.participantKey).toMatch(/^[A-Za-z0-9]{24}$/);
        expect(body.data.nickname).toBe("圣诞老人");
        expect(body.data.activityName).toBe("测试活动");
    });

    it("锁失败且活动不存在时返回 404", async () => {
        dbMock.tx.activity.updateMany.mockResolvedValue({ count: 0 });
        dbMock.tx.activity.findUnique.mockResolvedValue(null);

        const response = await POST(postRequest(validBody));
        const body = (await response.json()) as { error: string };

        expect(response.status).toBe(404);
        expect(body.error).toBe("无效的活动邀请码");
        expect(dbMock.tx.participant.create).not.toHaveBeenCalled();
    });

    it("锁失败且活动已擦除时返回 403", async () => {
        dbMock.tx.activity.updateMany.mockResolvedValue({ count: 0 });
        dbMock.tx.activity.findUnique.mockResolvedValue(
            activity({ scrubbedAt: new Date() })
        );

        const response = await POST(postRequest(validBody));
        const body = (await response.json()) as { error: string };

        expect(response.status).toBe(403);
        expect(body.error).toBe("活动敏感信息已清除，无法报名");
        expect(dbMock.tx.participant.create).not.toHaveBeenCalled();
    });

    it.each(["MATCHED", "REVEALED"] as const)(
        "锁失败且活动为 %s 时返回 403",
        async (status) => {
            dbMock.tx.activity.updateMany.mockResolvedValue({ count: 0 });
            dbMock.tx.activity.findUnique.mockResolvedValue(
                activity({ status })
            );

            const response = await POST(postRequest(validBody));
            const body = (await response.json()) as { error: string };

            expect(response.status).toBe(403);
            expect(body.error).toBe("活动已停止报名");
            expect(dbMock.tx.participant.create).not.toHaveBeenCalled();
        }
    );

    it("报名截止时返回 403 且不创建参与者", async () => {
        dbMock.tx.activity.findUnique.mockResolvedValue(
            activity({ deadline: new Date(Date.now() - 86_400_000) })
        );

        const response = await POST(postRequest(validBody));
        const body = (await response.json()) as { error: string };

        expect(response.status).toBe(403);
        expect(body.error).toBe("活动报名已截止");
        expect(dbMock.tx.participant.create).not.toHaveBeenCalled();
    });

    it("昵称已存在时返回 409 且不创建参与者", async () => {
        dbMock.tx.participant.findUnique.mockResolvedValue({ id: "other" });

        const response = await POST(postRequest(validBody));
        const body = (await response.json()) as { error: string };

        expect(response.status).toBe(409);
        expect(body.error).toBe("该昵称在当前活动中已被使用，请换一个");
        expect(dbMock.tx.participant.create).not.toHaveBeenCalled();
    });

    it("创建时触发 P2002 唯一约束冲突返回 409", async () => {
        dbMock.tx.participant.create.mockRejectedValue(
            new Prisma.PrismaClientKnownRequestError(
                "Unique constraint failed on the fields: (`activityId`,`nickname`)",
                { code: "P2002", clientVersion: "7.10.1" }
            )
        );

        const response = await POST(postRequest(validBody));

        expect(response.status).toBe(409);
    });
});
