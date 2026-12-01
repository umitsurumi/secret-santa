import { NextRequest, NextResponse } from "next/server";
import { getAdminKeyFromRequest } from "@/lib/api-auth";
import { prisma } from "@/lib/db";
import { scrubActivitySensitiveData } from "@/lib/scrub";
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

        const { scrubbedAt } = await scrubActivitySensitiveData(idWithoutPrefix);

        return NextResponse.json({
            success: true,
            data: { scrubbedAt },
            message: "敏感信息已清除",
        });
    } catch (error) {
        console.error("清除敏感信息失败:", error);
        return NextResponse.json(
            { error: "清除敏感信息失败，请稍后重试" },
            { status: 500 }
        );
    }
}
