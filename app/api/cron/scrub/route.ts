import { NextRequest, NextResponse } from "next/server";
import { scrubExpiredActivities } from "@/lib/scrub";
import { safeEqual } from "@/lib/security";

const CRON_SECRET_ENV = "CRON_SECRET";

export async function GET(request: NextRequest) {
    try {
        const cronSecret = process.env[CRON_SECRET_ENV];

        if (!cronSecret) {
            return NextResponse.json(
                { error: "CRON_SECRET 未配置" },
                { status: 500 }
            );
        }

        const authorization = request.headers.get("authorization") ?? "";
        const bearerPrefix = "Bearer ";

        if (!authorization.startsWith(bearerPrefix)) {
            return NextResponse.json(
                { error: "未授权的 Cron 请求" },
                { status: 401 }
            );
        }

        const token = authorization.slice(bearerPrefix.length).trim();

        if (!token || !safeEqual(token, cronSecret)) {
            return NextResponse.json(
                { error: "未授权的 Cron 请求" },
                { status: 401 }
            );
        }

        const { scrubbedCount, activityIds } = await scrubExpiredActivities(30);

        return NextResponse.json({
            success: true,
            data: { scrubbedCount, activityIds },
        });
    } catch (error) {
        console.error("Cron 清理敏感信息失败:", error);
        return NextResponse.json(
            { error: "Cron 清理失败，请稍后重试" },
            { status: 500 }
        );
    }
}
