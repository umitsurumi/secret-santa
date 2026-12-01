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

import { PATCH } from "@/app/api/reveal/note/route";

type ActivityStatus = "OPEN" | "MATCHED" | "REVEALED";

const PARTICIPANT_KEY = "Part1c1pantKeyForTests01";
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
        activity: {
            status: options.status,
            scrubbedAt: options.scrubbedAt ?? null
        }
    };
}

function noteRequest(body: unknown, headers: Record<string, string> = {}) {
    return new NextRequest("http://localhost/api/reveal/note", {
        method: "PATCH",
        headers: { "content-type": "application/json", ...headers },
        body: JSON.stringify(body)
    });
}

function authedHeaders(key = PARTICIPANT_KEY) {
    return { "x-participant-key": key };
}

async function readNote(response: Response) {
    const raw = await response.text();
    return JSON.parse(raw) as NoteEnvelope;
}

describe("PATCH /api/reveal/note 鉴权", () => {
    beforeEach(() => {
        vi.clearAllMocks();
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
        expect(dbMock.prisma.participant.update).not.toHaveBeenCalled();
    });
});

describe("PATCH /api/reveal/note 状态与内容规则", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("MATCHED 且未擦除时 trim 后更新祝福语", async () => {
        dbMock.prisma.participant.findUnique.mockResolvedValue(
            makeParticipant({ status: "MATCHED" })
        );
        dbMock.prisma.participant.update.mockResolvedValue({
            noteToTarget: "圣诞快乐"
        });

        const response = await PATCH(
            noteRequest(
                { noteToTarget: "  圣诞快乐  " },
                authedHeaders()
            )
        );
        const body = await readNote(response);

        expect(response.status).toBe(200);
        expect(dbMock.prisma.participant.update).toHaveBeenCalledWith({
            where: { id: PARTICIPANT_KEY },
            data: { noteToTarget: "圣诞快乐" },
            select: { noteToTarget: true }
        });
        expect(body).toEqual({
            success: true,
            data: { noteToTarget: "圣诞快乐" }
        });
    });

    it("纯空白祝福语更新为 null", async () => {
        dbMock.prisma.participant.findUnique.mockResolvedValue(
            makeParticipant({ status: "MATCHED" })
        );
        dbMock.prisma.participant.update.mockResolvedValue({
            noteToTarget: null
        });

        const response = await PATCH(
            noteRequest(
                { noteToTarget: "  \n\t  " },
                authedHeaders()
            )
        );
        const body = await readNote(response);

        expect(response.status).toBe(200);
        expect(dbMock.prisma.participant.update).toHaveBeenCalledWith({
            where: { id: PARTICIPANT_KEY },
            data: { noteToTarget: null },
            select: { noteToTarget: true }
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
        expect(dbMock.prisma.participant.update).not.toHaveBeenCalled();
    });

    it("OPEN 阶段返回 400 且不写库", async () => {
        dbMock.prisma.participant.findUnique.mockResolvedValue(
            makeParticipant({ status: "OPEN" })
        );

        const response = await PATCH(
            noteRequest({ noteToTarget: "祝福" }, authedHeaders())
        );

        expect(response.status).toBe(400);
        expect(dbMock.prisma.participant.update).not.toHaveBeenCalled();
    });

    it("REVEALED 阶段返回 403 且不写库", async () => {
        dbMock.prisma.participant.findUnique.mockResolvedValue(
            makeParticipant({ status: "REVEALED" })
        );

        const response = await PATCH(
            noteRequest({ noteToTarget: "祝福" }, authedHeaders())
        );

        expect(response.status).toBe(403);
        expect(dbMock.prisma.participant.update).not.toHaveBeenCalled();
    });

    it("已擦除活动返回 403 且不写库", async () => {
        dbMock.prisma.participant.findUnique.mockResolvedValue(
            makeParticipant({ status: "MATCHED", scrubbedAt: SCRUBBED_AT })
        );

        const response = await PATCH(
            noteRequest({ noteToTarget: "祝福" }, authedHeaders())
        );

        expect(response.status).toBe(403);
        expect(dbMock.prisma.participant.update).not.toHaveBeenCalled();
    });
});
