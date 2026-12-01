import { NextRequest, NextResponse } from "next/server";
import { requireAdminActivity } from "@/lib/api-guards";
import { Prisma } from "@/lib/generated/prisma/client";
import { MatchingError, performMatching } from "@/lib/matching";

/** 并发写入或事务冲突：重试通常即可成功，不应吞成 500 */
const CONCURRENT_PRISMA_ERROR_CODES = new Set([
    "P2025",
    "P2034",
    "P2028",
    "P2002",
]);

export async function POST(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id } = await params;
        const guard = await requireAdminActivity(request, id, {
            id: true,
            adminKey: true,
            status: true,
            scrubbedAt: true,
            participants: {
                select: { id: true },
            },
        });

        if (!guard.ok) {
            return guard.response;
        }

        const { activity, id: activityId } = guard;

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

        await performMatching(activityId);

        return NextResponse.json({
            success: true,
            data: { status: "MATCHED" },
            message: "抽选完成",
        });
    } catch (error) {
        if (error instanceof MatchingError) {
            switch (error.code) {
                case "ACTIVITY_NOT_FOUND":
                    return NextResponse.json(
                        { error: "活动不存在" },
                        { status: 404 }
                    );
                case "ACTIVITY_SCRUBBED":
                    return NextResponse.json(
                        { error: "活动已清除敏感信息，无法抽选" },
                        { status: 403 }
                    );
                case "ACTIVITY_NOT_OPEN":
                    return NextResponse.json(
                        { error: "活动状态已变化，可能已完成抽选，请刷新后重试" },
                        { status: 409 }
                    );
                case "NOT_ENOUGH_PARTICIPANTS":
                    return NextResponse.json(
                        { error: "至少需要 2 名参与者才能抽选" },
                        { status: 400 }
                    );
                case "INVALID_MATCHING":
                    break;
            }
        }

        if (
            error instanceof Prisma.PrismaClientKnownRequestError &&
            CONCURRENT_PRISMA_ERROR_CODES.has(error.code)
        ) {
            return NextResponse.json(
                { error: "抽选请求繁忙或状态已变化，请重试" },
                { status: 409 }
            );
        }

        console.error("触发抽选失败:", error);
        return NextResponse.json(
            { error: "抽选失败，请稍后重试" },
            { status: 500 }
        );
    }
}
