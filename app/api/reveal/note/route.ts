import { NextRequest, NextResponse } from "next/server";
import { getParticipantKeyFromRequest } from "@/lib/api-auth";
import { prisma } from "@/lib/db";

const MAX_NOTE_LENGTH = 1000;

export async function PATCH(request: NextRequest) {
    try {
        const participantKey = getParticipantKeyFromRequest(request);

        if (!participantKey) {
            return NextResponse.json(
                { error: "缺少 Participant Key，请通过 X-Participant-Key Header 传递" },
                { status: 401 }
            );
        }

        const participant = await prisma.participant.findUnique({
            where: { id: participantKey },
            include: {
                activity: {
                    select: {
                        status: true,
                        scrubbedAt: true,
                    },
                },
            },
        });

        if (!participant) {
            return NextResponse.json(
                { error: "Participant Key 无效" },
                { status: 404 }
            );
        }

        if (participant.activity.scrubbedAt !== null) {
            return NextResponse.json(
                { error: "活动敏感信息已清除，无法修改祝福语" },
                { status: 403 }
            );
        }

        if (participant.activity.status === "OPEN") {
            return NextResponse.json(
                { error: "报名阶段请通过资料修改接口更新祝福语" },
                { status: 400 }
            );
        }

        if (participant.activity.status !== "MATCHED") {
            return NextResponse.json(
                { error: "送礼人已公开，祝福语已锁定" },
                { status: 403 }
            );
        }

        let body: unknown;

        try {
            body = await request.json();
        } catch {
            return NextResponse.json(
                { error: "请求体不是合法的 JSON" },
                { status: 400 }
            );
        }

        const { noteToTarget } = (body ?? {}) as { noteToTarget?: unknown };

        if (typeof noteToTarget !== "string") {
            return NextResponse.json(
                { error: "祝福语格式无效" },
                { status: 400 }
            );
        }

        const trimmedNote = noteToTarget.trim();

        if (trimmedNote.length > MAX_NOTE_LENGTH) {
            return NextResponse.json(
                { error: `祝福语不能超过 ${MAX_NOTE_LENGTH} 个字符` },
                { status: 400 }
            );
        }

        const updated = await prisma.participant.update({
            where: { id: participant.id },
            data: {
                noteToTarget: trimmedNote || null,
            },
            select: {
                noteToTarget: true,
            },
        });

        return NextResponse.json({
            success: true,
            data: {
                noteToTarget: updated.noteToTarget,
            },
        });
    } catch (error) {
        console.error("更新祝福语失败:", error);
        return NextResponse.json(
            { error: "更新祝福语失败，请稍后重试" },
            { status: 500 }
        );
    }
}
