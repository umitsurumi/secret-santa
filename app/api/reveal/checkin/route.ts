import { NextRequest, NextResponse } from "next/server";
import {
    lockUnscrubbedActivity,
    requireParticipantKey,
} from "@/lib/api-guards";
import { prisma } from "@/lib/db";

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

        let body: unknown;

        try {
            body = await request.json();
        } catch {
            return NextResponse.json(
                { error: "请求体不是合法的 JSON" },
                { status: 400 }
            );
        }

        const { type, checked } = (body ?? {}) as {
            type?: unknown;
            checked?: unknown;
        };

        if (
            (type !== "sent" && type !== "received") ||
            typeof checked !== "boolean"
        ) {
            return NextResponse.json(
                { error: "参数无效，type 必须为 sent 或 received，checked 必须为布尔值" },
                { status: 400 }
            );
        }

        if (participant.activity.scrubbedAt !== null) {
            return NextResponse.json(
                { error: "活动敏感信息已清除，无法打卡" },
                { status: 403 }
            );
        }

        if (
            participant.activity.status !== "MATCHED" &&
            participant.activity.status !== "REVEALED"
        ) {
            return NextResponse.json(
                { error: "活动尚未抽选，无法打卡" },
                { status: 403 }
            );
        }

        const checkedAt = checked ? new Date() : null;

        // 同一事务内先锁 MATCHED/REVEALED 且未擦除的 Activity，再写打卡：
        // 阻断鉴权后并发擦除瞬间落库
        const result = await prisma.$transaction(async (tx) => {
            const locked = await lockUnscrubbedActivity(
                tx,
                participant.activity.id,
                { in: ["MATCHED", "REVEALED"] }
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
                        error: "活动敏感信息已清除，无法打卡",
                    };
                }

                return {
                    ok: false as const,
                    status: 403,
                    error: "活动尚未抽选，无法打卡",
                };
            }

            const updated = await tx.participant.update({
                where: { id: participant.id },
                data:
                    type === "sent"
                        ? { sentAt: checkedAt }
                        : { receivedAt: checkedAt },
                select: {
                    sentAt: true,
                    receivedAt: true,
                },
            });

            return {
                ok: true as const,
                sentAt: updated.sentAt,
                receivedAt: updated.receivedAt,
            };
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
                sentAt: result.sentAt,
                receivedAt: result.receivedAt,
            },
        });
    } catch (error) {
        console.error("更新打卡状态失败:", error);
        return NextResponse.json(
            { error: "更新打卡状态失败，请稍后重试" },
            { status: 500 }
        );
    }
}
