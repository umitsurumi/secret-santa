import { NextRequest, NextResponse } from "next/server";
import { getParticipantKeyFromRequest } from "@/lib/api-auth";
import { prisma } from "@/lib/db";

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
        const updated = await prisma.participant.update({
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

        return NextResponse.json({
            success: true,
            data: {
                sentAt: updated.sentAt,
                receivedAt: updated.receivedAt,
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
