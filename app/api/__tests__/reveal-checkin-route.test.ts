import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const dbMock = vi.hoisted(() => ({
    prisma: {
        participant: {
            findUnique: vi.fn(),
            update: vi.fn()
        }
    }
}));

vi.mock("@/lib/db", () => dbMock);

import { PATCH } from "@/app/api/reveal/checkin/route";

type ActivityStatus = "OPEN" | "MATCHED" | "REVEALED";

const PARTICIPANT_KEY = "Part1c1pantKeyForTests01";
const SCRUBBED_AT = new Date("2026-12-20T00:00:00.000Z");

interface CheckinEnvelope {
    success: boolean;
    data: { sentAt: string | null; receivedAt: string | null };
}

function makeParticipant(options: {
    status: ActivityStatus;
    scrubbedAt?: Date | null;
}) {
    return {
        id: PARTICIPANT_KEY,
        activity: {
            status: options.status,
            scrubbedAt: options.scrubbedAt ?? null
        }
    };
}

function checkinRequest(body: unknown, headers: Record<string, string> = {}) {
    return new NextRequest("http://localhost/api/reveal/checkin", {
        method: "PATCH",
        headers: { "content-type": "application/json", ...headers },
        body: JSON.stringify(body)
    });
}

function authedHeaders(key = PARTICIPANT_KEY) {
    return { "x-participant-key": key };
}

async function readCheckin(response: Response) {
    const raw = await response.text();
    return JSON.parse(raw) as CheckinEnvelope;
}

describe("PATCH /api/reveal/checkin 鉴权与参数校验", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("缺失 Participant Key 时返回 401，且不查询数据库", async () => {
        const response = await PATCH(
            checkinRequest({ type: "sent", checked: true })
        );

        expect(response.status).toBe(401);
        expect(dbMock.prisma.participant.findUnique).not.toHaveBeenCalled();
    });

    it.each([
        ["非法 type", { type: "delivered", checked: true }],
        ["非布尔 checked", { type: "sent", checked: "true" }],
        ["缺少 checked", { type: "sent" }]
    ])("%s 返回 400 且不写库", async (_label, body) => {
        dbMock.prisma.participant.findUnique.mockResolvedValue(
            makeParticipant({ status: "MATCHED" })
        );

        const response = await PATCH(
            checkinRequest(body, authedHeaders())
        );

        expect(response.status).toBe(400);
        expect(dbMock.prisma.participant.update).not.toHaveBeenCalled();
    });
});

describe("PATCH /api/reveal/checkin 打卡与撤销", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        dbMock.prisma.participant.update.mockImplementation(
            async ({
                data
            }: {
                data: { sentAt?: Date | null; receivedAt?: Date | null };
            }) => ({
                sentAt: data.sentAt ?? null,
                receivedAt: data.receivedAt ?? null
            })
        );
    });

    it.each(
        [
            ["MATCHED", "sent", true, "sentAt"],
            ["MATCHED", "sent", false, "sentAt"],
            ["MATCHED", "received", true, "receivedAt"],
            ["MATCHED", "received", false, "receivedAt"],
            ["REVEALED", "sent", true, "sentAt"],
            ["REVEALED", "sent", false, "sentAt"],
            ["REVEALED", "received", true, "receivedAt"],
            ["REVEALED", "received", false, "receivedAt"]
        ] as const
    )(
        "%s 阶段 %s checked=%s 时更新 %s",
        async (status, type, checked, field) => {
            dbMock.prisma.participant.findUnique.mockResolvedValue(
                makeParticipant({ status })
            );

            const response = await PATCH(
                checkinRequest({ type, checked }, authedHeaders())
            );
            const body = await readCheckin(response);

            expect(response.status).toBe(200);
            expect(dbMock.prisma.participant.update).toHaveBeenCalledWith({
                where: { id: PARTICIPANT_KEY },
                data: checked
                    ? { [field]: expect.any(Date) }
                    : { [field]: null },
                select: { sentAt: true, receivedAt: true }
            });
            expect(body.success).toBe(true);

            if (checked) {
                expect(typeof body.data[field]).toBe("string");
            } else {
                expect(body.data[field]).toBeNull();
            }
        }
    );

    it("OPEN 阶段返回 403 且不写库", async () => {
        dbMock.prisma.participant.findUnique.mockResolvedValue(
            makeParticipant({ status: "OPEN" })
        );

        const response = await PATCH(
            checkinRequest({ type: "sent", checked: true }, authedHeaders())
        );

        expect(response.status).toBe(403);
        expect(dbMock.prisma.participant.update).not.toHaveBeenCalled();
    });

    it.each(["MATCHED", "REVEALED"] as const)(
        "已擦除的 %s 活动返回 403 且不写库",
        async (status) => {
            dbMock.prisma.participant.findUnique.mockResolvedValue(
                makeParticipant({ status, scrubbedAt: SCRUBBED_AT })
            );

            const response = await PATCH(
                checkinRequest(
                    { type: "received", checked: true },
                    authedHeaders()
                )
            );

            expect(response.status).toBe(403);
            expect(dbMock.prisma.participant.update).not.toHaveBeenCalled();
        }
    );
});
