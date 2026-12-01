import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const dbMock = vi.hoisted(() => ({
    prisma: {
        participant: {
            findUnique: vi.fn()
        }
    }
}));

const encryptionMock = vi.hoisted(() => ({
    decryptParticipantData: vi.fn()
}));

vi.mock("@/lib/db", () => dbMock);
vi.mock("@/lib/encryption", () => encryptionMock);

import { GET } from "@/app/api/reveal/route";

type ActivityStatus = "OPEN" | "MATCHED" | "REVEALED";

const PARTICIPANT_KEY = "Part1c1pantKeyForTests01";
const ADMIN_KEY = "Adm1nKeyForDeleteTests01";
const SENT_AT = new Date("2026-12-10T09:00:00.000Z");
const SCRUBBED_AT = new Date("2026-12-20T00:00:00.000Z");

const SENDER_NICKNAME = "神秘送礼人";
const SENDER_SOCIAL = "sender-social-secret";
const SENDER_NOTE_TO_SANTA = "送礼人的私密愿望清单";
const SENDER_NOTE_TO_TARGET = "祝你圣诞快乐";

interface RevealEnvelope {
    success: boolean;
    data: {
        activity: {
            id: string;
            name: string;
            description: string | null;
            status: ActivityStatus;
            deadline: string;
            scrubbedAt: string | null;
        };
        participant: {
            id: string;
            nickname: string;
            socialAccount: string | null;
            realName: string | null;
            phone: string | null;
            address: string | null;
            noteToSanta: string;
            noteToTarget: string | null;
            sentAt: string | null;
            receivedAt: string | null;
        };
        target?: {
            nickname: string;
            socialAccount: string | null;
            noteToSanta: string;
            realName: string | null;
            phone: string | null;
            address: string | null;
        };
        incomingGift?: { sentAt: string | null };
        sender?: {
            nickname: string;
            socialAccount: string | null;
            noteToTarget: string | null;
        };
    };
}

function makeActivity(status: ActivityStatus, scrubbedAt: Date | null = null) {
    return {
        id: "act_test",
        adminKey: ADMIN_KEY,
        name: "圣诞交换 2026",
        description: "测试活动",
        status,
        deadline: new Date("2026-12-25T00:00:00.000Z"),
        scrubbedAt,
        createdAt: new Date("2026-12-01T00:00:00.000Z")
    };
}

function makeTarget() {
    return {
        id: "par_target",
        nickname: "收礼人",
        socialAccount: "target-social",
        realName: "target-real.enc",
        phone: "target-phone.enc",
        address: "target-address.enc",
        noteToSanta: "收礼人的愿望清单"
    };
}

function makeSender() {
    return {
        id: "par_sender",
        nickname: SENDER_NICKNAME,
        socialAccount: SENDER_SOCIAL,
        realName: "sender-real.enc",
        phone: "sender-phone.enc",
        address: "sender-address.enc",
        noteToSanta: SENDER_NOTE_TO_SANTA,
        noteToTarget: SENDER_NOTE_TO_TARGET,
        sentAt: SENT_AT,
        receivedAt: null
    };
}

function makeParticipant(options: {
    status: ActivityStatus;
    scrubbedAt?: Date | null;
    target?: ReturnType<typeof makeTarget> | null;
    sender?: ReturnType<typeof makeSender> | null;
}) {
    return {
        id: PARTICIPANT_KEY,
        activityId: "act_test",
        nickname: "我",
        socialAccount: "own-social",
        realName: "own-real.enc",
        phone: "own-phone.enc",
        address: "own-address.enc",
        noteToSanta: "我的愿望清单",
        noteToTarget: "我的祝福语",
        sentAt: null,
        receivedAt: null,
        activity: makeActivity(options.status, options.scrubbedAt ?? null),
        target: options.target ?? null,
        sender: options.sender ?? null
    };
}

function revealRequest(headers: Record<string, string> = {}) {
    return new NextRequest("http://localhost/api/reveal", { headers });
}

function authedHeaders(key = PARTICIPANT_KEY) {
    return { "x-participant-key": key };
}

async function readReveal(response: Response) {
    const raw = await response.text();
    return { raw, body: JSON.parse(raw) as RevealEnvelope };
}

describe("GET /api/reveal 鉴权", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("缺失 Participant Key 时直接返回 401，且不查询数据库", async () => {
        const response = await GET(revealRequest());

        expect(response.status).toBe(401);
        expect(dbMock.prisma.participant.findUnique).not.toHaveBeenCalled();
    });

    it("Participant Key 无效时返回 404", async () => {
        dbMock.prisma.participant.findUnique.mockResolvedValue(null);

        const response = await GET(
            revealRequest(authedHeaders("unknown-participant-key"))
        );

        expect(response.status).toBe(404);
    });
});

describe("GET /api/reveal 阶段数据最小化", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        encryptionMock.decryptParticipantData.mockImplementation(
            (data: {
                realName: string | null;
                phone: string | null;
                address: string | null;
            }) => ({
                realName: data.realName ? `decrypted:${data.realName}` : null,
                phone: data.phone ? `decrypted:${data.phone}` : null,
                address: data.address ? `decrypted:${data.address}` : null
            })
        );
    });

    it("OPEN 阶段只返回自身资料，不返回 target、incomingGift 与 sender", async () => {
        dbMock.prisma.participant.findUnique.mockResolvedValue(
            makeParticipant({
                status: "OPEN",
                target: makeTarget(),
                sender: makeSender()
            })
        );

        const response = await GET(revealRequest(authedHeaders()));
        const { raw, body } = await readReveal(response);

        expect(response.status).toBe(200);
        expect(body.success).toBe(true);
        expect(body.data.participant).toMatchObject({
            id: PARTICIPANT_KEY,
            nickname: "我",
            socialAccount: "own-social",
            realName: "decrypted:own-real.enc",
            phone: "decrypted:own-phone.enc",
            address: "decrypted:own-address.enc"
        });
        expect(body.data).not.toHaveProperty("target");
        expect(body.data).not.toHaveProperty("incomingGift");
        expect(body.data).not.toHaveProperty("sender");
        expect(raw).not.toContain(SENDER_NICKNAME);
        expect(raw).not.toContain(SENDER_SOCIAL);
        expect(encryptionMock.decryptParticipantData).toHaveBeenCalledTimes(1);
        expect(encryptionMock.decryptParticipantData).toHaveBeenCalledWith({
            realName: "own-real.enc",
            phone: "own-phone.enc",
            address: "own-address.enc"
        });
    });

    it("MATCHED 阶段返回 target 解密收货信息与 incomingGift.sentAt，且不暴露 sender", async () => {
        dbMock.prisma.participant.findUnique.mockResolvedValue(
            makeParticipant({
                status: "MATCHED",
                target: makeTarget(),
                sender: makeSender()
            })
        );

        const response = await GET(revealRequest(authedHeaders()));
        const { raw, body } = await readReveal(response);

        expect(response.status).toBe(200);
        expect(body.data.target).toEqual({
            nickname: "收礼人",
            socialAccount: "target-social",
            noteToSanta: "收礼人的愿望清单",
            realName: "decrypted:target-real.enc",
            phone: "decrypted:target-phone.enc",
            address: "decrypted:target-address.enc"
        });
        expect(body.data.incomingGift).toEqual({
            sentAt: SENT_AT.toISOString()
        });
        expect(body.data).not.toHaveProperty("sender");
        expect(raw).not.toContain(SENDER_NICKNAME);
        expect(raw).not.toContain(SENDER_SOCIAL);
        expect(raw).not.toContain(SENDER_NOTE_TO_SANTA);
        expect(raw).not.toContain(SENDER_NOTE_TO_TARGET);
        expect(raw).not.toContain("sender-real.enc");
        expect(raw).not.toContain("sender-phone.enc");
        expect(raw).not.toContain("sender-address.enc");
        expect(encryptionMock.decryptParticipantData).toHaveBeenCalledTimes(2);
        expect(encryptionMock.decryptParticipantData).toHaveBeenNthCalledWith(
            2,
            {
                realName: "target-real.enc",
                phone: "target-phone.enc",
                address: "target-address.enc"
            }
        );
    });

    it("REVEALED 阶段只返回 sender 的最小身份字段", async () => {
        dbMock.prisma.participant.findUnique.mockResolvedValue(
            makeParticipant({
                status: "REVEALED",
                target: makeTarget(),
                sender: makeSender()
            })
        );

        const response = await GET(revealRequest(authedHeaders()));
        const { raw, body } = await readReveal(response);

        expect(response.status).toBe(200);
        expect(body.data.sender).toEqual({
            nickname: SENDER_NICKNAME,
            socialAccount: SENDER_SOCIAL,
            noteToTarget: SENDER_NOTE_TO_TARGET
        });
        expect(body.data.sender).not.toHaveProperty("noteToSanta");
        expect(body.data.activity).not.toHaveProperty("adminKey");
        expect(raw).not.toContain(SENDER_NOTE_TO_SANTA);
        expect(raw).not.toContain("sender-real.enc");
        expect(raw).not.toContain("sender-phone.enc");
        expect(raw).not.toContain("sender-address.enc");
        expect(raw).not.toContain(ADMIN_KEY);
    });

    it("已擦除活动不触发解密，并返回全部 null 敏感字段", async () => {
        dbMock.prisma.participant.findUnique.mockResolvedValue(
            makeParticipant({
                status: "REVEALED",
                scrubbedAt: SCRUBBED_AT,
                target: makeTarget(),
                sender: makeSender()
            })
        );

        const response = await GET(revealRequest(authedHeaders()));
        const { body } = await readReveal(response);

        expect(response.status).toBe(200);
        expect(encryptionMock.decryptParticipantData).not.toHaveBeenCalled();
        expect(body.data.activity.scrubbedAt).toBe(SCRUBBED_AT.toISOString());
        expect(body.data.participant).toMatchObject({
            socialAccount: null,
            realName: null,
            phone: null,
            address: null
        });
        expect(body.data.target).toMatchObject({
            socialAccount: null,
            realName: null,
            phone: null,
            address: null
        });
        expect(body.data.sender).toMatchObject({
            nickname: SENDER_NICKNAME,
            socialAccount: null,
            noteToTarget: SENDER_NOTE_TO_TARGET
        });
    });
});
