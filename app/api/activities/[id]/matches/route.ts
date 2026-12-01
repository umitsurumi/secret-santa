import { NextRequest, NextResponse } from "next/server";
import { requireAdminActivity } from "@/lib/api-guards";
import { prisma } from "@/lib/db";

export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id } = await params;
        const guard = await requireAdminActivity(request, id, {
            id: true,
            adminKey: true,
            status: true,
        });

        if (!guard.ok) {
            return guard.response;
        }

        const { activity, id: activityId } = guard;

        if (activity.status === "OPEN") {
            return NextResponse.json(
                { error: "活动尚未抽选，无法查看匹配结果" },
                { status: 400 }
            );
        }

        const participants = await prisma.participant.findMany({
            where: {
                activityId,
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
