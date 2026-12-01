import { NextRequest, NextResponse } from "next/server";
import { requireAdminActivity } from "@/lib/api-guards";
import { scrubActivitySensitiveData } from "@/lib/scrub";

export async function POST(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id } = await params;
        const guard = await requireAdminActivity(request, id, {
            id: true,
            adminKey: true,
        });

        if (!guard.ok) {
            return guard.response;
        }

        const { scrubbedAt } = await scrubActivitySensitiveData(guard.id);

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
