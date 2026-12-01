import { NextRequest, NextResponse } from "next/server";
import { getAdminKeyFromRequest } from "@/lib/api-auth";
import { prisma } from "@/lib/db";
import { performMatching } from "@/lib/matching";
import { safeEqual } from "@/lib/security";
import { normalizeKey } from "@/lib/utils";

export async function POST(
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
                scrubbedAt: true,
                participants: {
                    select: { id: true },
                },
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

        if (activity.scrubbedAt !== null) {
            return NextResponse.json(
                { error: "活动已清除敏感信息，无法抽选" },
                { status: 403 }
            );
        }

        if (activity.status !== "OPEN") {
            return NextResponse.json(
                { error: "活动不是报名中状态，无法抽选" },
                { status: 400 }
            );
        }

        if (activity.participants.length < 2) {
            return NextResponse.json(
                { error: "至少需要 2 名参与者才能抽选" },
                { status: 400 }
            );
        }

        await performMatching(idWithoutPrefix);

        return NextResponse.json({
            success: true,
            data: { status: "MATCHED" },
            message: "抽选完成",
        });
    } catch (error) {
        console.error("触发抽选失败:", error);
        return NextResponse.json(
            { error: "抽选失败，请稍后重试" },
            { status: 500 }
        );
    }
}
