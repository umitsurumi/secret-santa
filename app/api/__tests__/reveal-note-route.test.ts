import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const dbMock = vi.hoisted(() => {
    const tx = {
        activity: {
            updateMany: vi.fn(),
            findUnique: vi.fn(),
        },
        participant: {
            update: vi.fn(),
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

import { PATCH } from "@/app/api/reveal/note/route";

type ActivityStatus = "OPEN" | "MATCHED" | "REVEALED";

const PARTICIPANT_KEY = "Part1c1pantKeyForTests01";
const ACTIVITY_ID = "act_test";
const SCRUBBED_AT = new Date("2026-12-20T00:00:00.000Z");

interface NoteEnvelope {
    success: boolean;
    data: { noteToTarget: string | null };
}

function makeParticipant(options: {
    status: ActivityStatus;
    scrubbedAt?: Date | null;
}) {
    return {
        id: PARTICIPANT_KEY,
        activityId: ACTIVITY_ID,
        activity: {
            id: ACTIVITY_ID,
            status: options.status,
            scrubbedAt: options.scrubbedAt ?? null,
        },
    };
}

function noteRequest(body: unknown, headers: Record<string, string> = {}) {
    return new NextRequest("http://localhost/api/reveal/note", {
        method: "PATCH",
        headers: { "content-type": "application/json", ...headers },
        body: JSON.stringify(body),
    });
}

function authedHeaders(key = PARTICIPANT_KEY) {
    return { "x-participant-key": key };
}

function useTransaction() {
    dbMock.prisma.$transaction.mockImplementation(
        async (callback: (client: typeof dbMock.tx) => Promise<unknown>) =>
            callback(dbMock.tx)
    );
}

async function readNote(response: Response) {
    const raw = await response.text();
    return JSON.parse(raw) as NoteEnvelope;
}

describe("PATCH /api/reveal/note 鉴权", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        useTransaction();
        dbMock.tx.activity.updateMany.mockResolvedValue({ count: 1 });
    });

    it("缺失 Participant Key 时返回 401，且不查询数据库", async () => {
        const response = await PATCH(noteRequest({ noteToTarget: "祝福" }));

        expect(response.status).toBe(401);
        expect(dbMock.prisma.participant.findUnique).not.toHaveBeenCalled();
    });

    it("Participant Key 无效时返回 404", async () => {
        dbMock.prisma.participant.findUnique.mockResolvedValue(null);

        const response = await PATCH(
            noteRequest(
                { noteToTarget: "祝福" },
                authedHeaders("unknown-participant-key")
            )
        );

        expect(response.status).toBe(404);
        expect(dbMock.tx.participant.update).not.toHaveBeenCalled();
    });
});

describe("PATCH /api/reveal/note 状态与内容规则", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        useTransaction();
        dbMock.tx.activity.updateMany.mockResolvedValue({ count: 1 });
    });

    it("MATCHED 且未擦除时锁 Activity 后 trim 更新祝福语", async () => {
        dbMock.prisma.participant.findUnique.mockResolvedValue(
            makeParticipant({ status: "MATCHED" })
        );
        dbMock.tx.participant.update.mockResolvedValue({
            noteToTarget: "圣诞快乐",
        });

        const response = await PATCH(
            noteRequest(
                { noteToTarget: "  圣诞快乐  " },
                authedHeaders()
            )
        );
        const body = await readNote(response);

        expect(response.status).toBe(200);
        expect(dbMock.tx.activity.updateMany).toHaveBeenCalledWith({
            where: { id: ACTIVITY_ID, status: "MATCHED", scrubbedAt: null },
            data: { scrubbedAt: null },
        });
        expect(dbMock.tx.participant.update).toHaveBeenCalledWith({
            where: { id: PARTICIPANT_KEY },
            data: { noteToTarget: "圣诞快乐" },
            select: { noteToTarget: true },
        });

        const lockOrder =
            dbMock.tx.activity.updateMany.mock.invocationCallOrder[0];
        const writeOrder =
            dbMock.tx.participant.update.mock.invocationCallOrder[0];

        expect(writeOrder).toBeGreaterThan(lockOrder);
        expect(body).toEqual({
            success: true,
            data: { noteToTarget: "圣诞快乐" },
        });
    });

    it("纯空白祝福语更新为 null", async () => {
        dbMock.prisma.participant.findUnique.mockResolvedValue(
            makeParticipant({ status: "MATCHED" })
        );
        dbMock.tx.participant.update.mockResolvedValue({
            noteToTarget: null,
        });

        const response = await PATCH(
            noteRequest(
                { noteToTarget: "  \n\t  " },
                authedHeaders()
            )
        );
        const body = await readNote(response);

        expect(response.status).toBe(200);
        expect(dbMock.tx.participant.update).toHaveBeenCalledWith({
            where: { id: PARTICIPANT_KEY },
            data: { noteToTarget: null },
            select: { noteToTarget: true },
        });
        expect(body.data.noteToTarget).toBeNull();
    });

    it("超过 1000 字返回 400 且不写库", async () => {
        dbMock.prisma.participant.findUnique.mockResolvedValue(
            makeParticipant({ status: "MATCHED" })
        );

        const response = await PATCH(
            noteRequest(
                { noteToTarget: "a".repeat(1001) },
                authedHeaders()
            )
        );

        expect(response.status).toBe(400);
        expect(dbMock.prisma.$transaction).not.toHaveBeenCalled();
        expect(dbMock.tx.participant.update).not.toHaveBeenCalled();
    });

    it("OPEN 阶段返回 400 且不写库", async () => {
        dbMock.prisma.participant.findUnique.mockResolvedValue(
            makeParticipant({ status: "OPEN" })
        );

        const response = await PATCH(
            noteRequest({ noteToTarget: "祝福" }, authedHeaders())
        );

        expect(response.status).toBe(400);
        expect(dbMock.prisma.$transaction).not.toHaveBeenCalled();
        expect(dbMock.tx.participant.update).not.toHaveBeenCalled();
    });

    it("REVEALED 阶段返回 403 且不写库", async () => {
        dbMock.prisma.participant.findUnique.mockResolvedValue(
            makeParticipant({ status: "REVEALED" })
        );

        const response = await PATCH(
            noteRequest({ noteToTarget: "祝福" }, authedHeaders())
        );

        expect(response.status).toBe(403);
        expect(dbMock.prisma.$transaction).not.toHaveBeenCalled();
        expect(dbMock.tx.participant.update).not.toHaveBeenCalled();
    });

    it("已擦除活动返回 403 且不写库", async () => {
        dbMock.prisma.participant.findUnique.mockResolvedValue(
            makeParticipant({ status: "MATCHED", scrubbedAt: SCRUBBED_AT })
        );

        const response = await PATCH(
            noteRequest({ noteToTarget: "祝福" }, authedHeaders())
        );

        expect(response.status).toBe(403);
        expect(dbMock.prisma.$transaction).not.toHaveBeenCalled();
        expect(dbMock.tx.participant.update).not.toHaveBeenCalled();
    });

    it("并发擦除导致行锁落空时返回 403 且不写库", async () => {
        dbMock.prisma.participant.findUnique.mockResolvedValue(
            makeParticipant({ status: "MATCHED" })
        );
        dbMock.tx.activity.updateMany.mockResolvedValue({ count: 0 });
        dbMock.tx.activity.findUnique.mockResolvedValue({
            status: "MATCHED",
            scrubbedAt: SCRUBBED_AT,
        });

        const response = await PATCH(
            noteRequest({ noteToTarget: "祝福" }, authedHeaders())
        );
        const body = (await response.json()) as { error: string };

        expect(response.status).toBe(403);
        expect(body.error).toContain("敏感信息已清除");
        expect(dbMock.tx.participant.update).not.toHaveBeenCalled();
    });

    it("并发公开送礼人导致行锁落空时返回 403 且不写库", async () => {
        dbMock.prisma.participant.findUnique.mockResolvedValue(
            makeParticipant({ status: "MATCHED" })
        );
        dbMock.tx.activity.updateMany.mockResolvedValue({ count: 0 });
        dbMock.tx.activity.findUnique.mockResolvedValue({
            status: "REVEALED",
            scrubbedAt: null,
        });

        const response = await PATCH(
            noteRequest({ noteToTarget: "祝福" }, authedHeaders())
        );
        const body = (await response.json()) as { error: string };

        expect(response.status).toBe(403);
        expect(body.error).toContain("祝福语已锁定");
        expect(dbMock.tx.participant.update).not.toHaveBeenCalled();
    });
});
