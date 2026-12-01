import { NextRequest, NextResponse } from "next/server";
import {
    lockUnscrubbedActivity,
    requireParticipantKey,
} from "@/lib/api-guards";
import { prisma } from "@/lib/db";

const MAX_NOTE_LENGTH = 1000;

export async function PATCH(request: NextRequest) {
    try {
        const auth = requireParticipantKey(request);

        if (!auth.ok) {
            return auth.response;
        }

        const participantKey = auth.participantKey;

        const participant = await prisma.participant.findUnique({
            where: { id: participantKey },
            include: {
                activity: {
                    select: {
                        id: true,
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

        // 同一事务内先锁 MATCHED 且未擦除的 Activity，再写祝福语：
        // 阻断鉴权后并发擦除/公开送礼人瞬间落库
        const result = await prisma.$transaction(async (tx) => {
            const locked = await lockUnscrubbedActivity(
                tx,
                participant.activity.id,
                "MATCHED"
            );

            if (!locked) {
                const current = await tx.activity.findUnique({
                    where: { id: participant.activity.id },
                    select: { status: true, scrubbedAt: true },
                });

                if (!current || current.scrubbedAt !== null) {
                    return {
                        ok: false as const,
                        status: 403,
                        error: "活动敏感信息已清除，无法修改祝福语",
                    };
                }

                if (current.status === "REVEALED") {
                    return {
                        ok: false as const,
                        status: 403,
                        error: "送礼人已公开，祝福语已锁定",
                    };
                }

                return {
                    ok: false as const,
                    status: 400,
                    error: "报名阶段请通过资料修改接口更新祝福语",
                };
            }

            const updated = await tx.participant.update({
                where: { id: participant.id },
                data: {
                    noteToTarget: trimmedNote || null,
                },
                select: {
                    noteToTarget: true,
                },
            });

            return { ok: true as const, noteToTarget: updated.noteToTarget };
        });

        if (!result.ok) {
            return NextResponse.json(
                { error: result.error },
                { status: result.status }
            );
        }

        return NextResponse.json({
            success: true,
            data: {
                noteToTarget: result.noteToTarget,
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
