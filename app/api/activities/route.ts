import { NextRequest, NextResponse } from "next/server";
import { getAdminKeyFromRequest } from "@/lib/api-auth";
import { prisma } from "@/lib/db";
import { generateSecureKey, safeEqual } from "@/lib/security";

export async function POST(request: NextRequest) {
    let body: unknown;

    try {
        body = await request.json();
    } catch {
        return NextResponse.json(
            { error: "请求体不是合法的 JSON" },
            { status: 400 }
        );
    }

    try {
        const { name, description, deadline } = (body ?? {}) as {
            name?: unknown;
            description?: unknown;
            deadline?: unknown;
        };

        const trimmedName = typeof name === "string" ? name.trim() : "";

        if (!trimmedName) {
            return NextResponse.json(
                { error: "活动名称不能为空" },
                { status: 400 }
            );
        }

        if (deadline === undefined || deadline === null || deadline === "") {
            return NextResponse.json(
                { error: "截止时间不能为空" },
                { status: 400 }
            );
        }

        if (typeof deadline !== "string" && typeof deadline !== "number") {
            return NextResponse.json(
                { error: "无效的截止时间格式" },
                { status: 400 }
            );
        }

        const deadlineDate = new Date(deadline);

        if (isNaN(deadlineDate.getTime())) {
            return NextResponse.json(
                { error: "无效的截止时间格式" },
                { status: 400 }
            );
        }

        if (
            description !== undefined &&
            description !== null &&
            typeof description !== "string"
        ) {
            return NextResponse.json(
                { error: "活动描述格式无效" },
                { status: 400 }
            );
        }

        const trimmedDescription =
            typeof description === "string" ? description.trim() || null : null;

        const activity = await prisma.activity.create({
            data: {
                id: generateSecureKey(24),
                adminKey: generateSecureKey(24),
                name: trimmedName,
                description: trimmedDescription,
                deadline: deadlineDate,
            },
        });

        return NextResponse.json({
            success: true,
            data: {
                activityId: activity.id,
                adminKey: activity.adminKey,
                name: activity.name,
                deadline: activity.deadline,
            },
            message: "活动创建成功，请妥善保存 Admin Key",
        });
    } catch (error) {
        console.error("创建活动失败:", error);
        return NextResponse.json(
            { error: "创建活动失败，请稍后重试" },
            { status: 500 }
        );
    }
}

export async function GET(request: NextRequest) {
    try {
        const adminKey = getAdminKeyFromRequest(request);

        if (!adminKey) {
            return NextResponse.json(
                { error: "缺少 Admin Key，请通过 X-Admin-Key Header 传递" },
                { status: 401 }
            );
        }

        const activity = await prisma.activity.findUnique({
            where: { adminKey },
            select: {
                id: true,
                adminKey: true,
                name: true,
                description: true,
                status: true,
                deadline: true,
                scrubbedAt: true,
                createdAt: true,
                participants: {
                    select: {
                        id: true,
                        nickname: true,
                        socialAccount: true,
                        sentAt: true,
                        receivedAt: true,
                        createdAt: true,
                    },
                    orderBy: { createdAt: "asc" },
                },
            },
        });

        if (!activity || !safeEqual(adminKey, activity.adminKey)) {
            return NextResponse.json(
                { error: "活动不存在或 Admin Key 无效" },
                { status: 403 }
            );
        }

        const { adminKey: _storedAdminKey, participants, ...activityInfo } =
            activity;

        const progress = {
            total: participants.length,
            sentCount: participants.filter(
                (participant) => participant.sentAt !== null
            ).length,
            receivedCount: participants.filter(
                (participant) => participant.receivedAt !== null
            ).length,
        };

        return NextResponse.json({
            success: true,
            data: {
                ...activityInfo,
                participants,
                progress,
            },
        });
    } catch (error) {
        console.error("获取活动信息失败:", error);
        return NextResponse.json(
            { error: "获取活动信息失败，请稍后重试" },
            { status: 500 }
        );
    }
}
