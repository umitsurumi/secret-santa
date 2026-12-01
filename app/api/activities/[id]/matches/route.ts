import { NextRequest, NextResponse } from "next/server";
import { getAdminKeyFromRequest } from "@/lib/api-auth";
import { prisma } from "@/lib/db";
import { safeEqual } from "@/lib/security";
import { normalizeKey } from "@/lib/utils";

export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id } = await params;
        const idWithoutPrefix = normalizeKey(id ?? "");

        if (!idWithoutPrefix) {
            return NextResponse.json(
                { error: "缺少活动 ID" },
                { status: 400 }
            );
        }

        const adminKey = getAdminKeyFromRequest(request);

        if (!adminKey) {
            return NextResponse.json(
                { error: "缺少 Admin Key，请通过 X-Admin-Key Header 传递" },
                { status: 401 }
            );
        }

        const activity = await prisma.activity.findUnique({
            where: { id: idWithoutPrefix },
            select: {
                id: true,
                adminKey: true,
                status: true,
            },
        });

        if (!activity) {
            return NextResponse.json(
                { error: "活动不存在" },
                { status: 404 }
            );
        }

        if (!safeEqual(adminKey, activity.adminKey)) {
            return NextResponse.json(
                { error: "Admin Key 无效" },
                { status: 403 }
            );
        }

        if (activity.status === "OPEN") {
            return NextResponse.json(
                { error: "活动尚未抽选，无法查看匹配结果" },
                { status: 400 }
            );
        }

        const participants = await prisma.participant.findMany({
            where: {
                activityId: idWithoutPrefix,
                targetId: { not: null },
            },
            select: {
                id: true,
                nickname: true,
                target: {
                    select: {
                        id: true,
                        nickname: true,
                    },
                },
            },
            orderBy: { createdAt: "asc" },
        });

        const matches = participants.flatMap((participant) =>
            participant.target
                ? [
                      {
                          participantId: participant.id,
                          participantNickname: participant.nickname,
                          targetId: participant.target.id,
                          targetNickname: participant.target.nickname,
                      },
                  ]
                : []
        );

        return NextResponse.json({
            success: true,
            data: { matches },
        });
    } catch (error) {
        console.error("获取匹配结果失败:", error);
        return NextResponse.json(
            { error: "获取匹配结果失败，请稍后重试" },
            { status: 500 }
        );
    }
}
