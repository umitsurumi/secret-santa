import { NextRequest, NextResponse } from "next/server";
import {
    lockUnscrubbedActivity,
    requireAdminActivity,
} from "@/lib/api-guards";
import { prisma } from "@/lib/db";
import type { ActivityStatus } from "@/lib/generated/prisma/enums";
import { normalizeKey } from "@/lib/utils";

const ACTIVITY_RESULT_SELECT = {
    id: true,
    name: true,
    description: true,
    status: true,
    deadline: true,
    scrubbedAt: true,
    createdAt: true,
} as const;

export async function GET(
    _request: NextRequest,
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

        const activity = await prisma.activity.findUnique({
            where: { id: idWithoutPrefix },
            select: {
                id: true,
                name: true,
                description: true,
                status: true,
                deadline: true,
                scrubbedAt: true,
            },
        });

        if (!activity) {
            return NextResponse.json({ error: "活动不存在" }, { status: 404 });
        }

        return NextResponse.json({
            success: true,
            data: activity,
        });
    } catch (error) {
        console.error("获取活动信息失败:", error);
        return NextResponse.json(
            { error: "获取活动信息失败" },
            { status: 500 }
        );
    }
}

export async function PATCH(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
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
        const { id } = await params;
        const guard = await requireAdminActivity(request, id, {
            id: true,
            adminKey: true,
            status: true,
            scrubbedAt: true,
        });

        if (!guard.ok) {
            return guard.response;
        }

        const { activity, id: activityId } = guard;

        const { deadline, description, status } = (body ?? {}) as {
            deadline?: unknown;
            description?: unknown;
            status?: unknown;
        };

        const updateData: {
            deadline?: Date;
            description?: string | null;
            status?: ActivityStatus;
        } = {};

        const isFrozen =
            activity.status !== "OPEN" || activity.scrubbedAt !== null;

        if (deadline !== undefined) {
            if (isFrozen) {
                return NextResponse.json(
                    {
                        error: "活动已抽选或敏感信息已清除，无法修改截止时间",
                    },
                    { status: 403 }
                );
            }

            if (deadline === null) {
                return NextResponse.json(
                    { error: "无效的截止时间格式" },
                    { status: 400 }
                );
            }

            if (typeof deadline !== "string" && typeof deadline !== "number") {
                return NextResponse.json(
                    { error: "无效的截止时间格式" },
                    { status: 400 }
                );
            }

            const newDeadline = new Date(deadline);

            if (isNaN(newDeadline.getTime())) {
                return NextResponse.json(
                    { error: "无效的截止时间格式" },
                    { status: 400 }
                );
            }

            updateData.deadline = newDeadline;
        }

        if (description !== undefined) {
            if (isFrozen) {
                return NextResponse.json(
                    {
                        error: "活动已抽选或敏感信息已清除，无法修改活动描述",
                    },
                    { status: 403 }
                );
            }

            if (description !== null && typeof description !== "string") {
                return NextResponse.json(
                    { error: "活动描述格式无效" },
                    { status: 400 }
                );
            }

            updateData.description =
                typeof description === "string"
                    ? description.trim() || null
                    : null;
        }

        if (status !== undefined) {
            // 仅支持 MATCHED -> REVEALED；已擦除也允许，以便公开祝福留念
            if (status !== "REVEALED" || activity.status !== "MATCHED") {
                return NextResponse.json(
                    { error: "非法的活动状态流转" },
                    { status: 400 }
                );
            }

            updateData.status = "REVEALED";
        }

        if (Object.keys(updateData).length === 0) {
            return NextResponse.json(
                { error: "没有可更新的字段" },
                { status: 400 }
            );
        }

        // MATCHED -> REVEALED 允许已擦除：条件更新保证只从 MATCHED 流转
        if (updateData.status === "REVEALED") {
            const transitioned = await prisma.activity.updateMany({
                where: { id: activityId, status: "MATCHED" },
                data: { status: "REVEALED" },
            });

            if (transitioned.count === 0) {
                return NextResponse.json(
                    { error: "活动状态已变化，请刷新后重试" },
                    { status: 409 }
                );
            }

            const updatedActivity = await prisma.activity.findUnique({
                where: { id: activityId },
                select: ACTIVITY_RESULT_SELECT,
            });

            if (!updatedActivity) {
                return NextResponse.json(
                    { error: "活动不存在" },
                    { status: 404 }
                );
            }

            return NextResponse.json({
                success: true,
                data: updatedActivity,
                message: "活动已更新",
            });
        }

        // 截止时间/描述修改：事务内先锁 OPEN 且未擦除的 Activity 再写入
        const updatedActivity = await prisma.$transaction(async (tx) => {
            const locked = await lockUnscrubbedActivity(
                tx,
                activityId,
                "OPEN"
            );

            if (!locked) {
                return null;
            }

            return tx.activity.update({
                where: { id: activityId },
                data: updateData,
                select: ACTIVITY_RESULT_SELECT,
            });
        });

        if (!updatedActivity) {
            return NextResponse.json(
                {
                    error:
                        updateData.deadline !== undefined
                            ? "活动已抽选或敏感信息已清除，无法修改截止时间"
                            : "活动已抽选或敏感信息已清除，无法修改活动描述",
                },
                { status: 403 }
            );
        }

        return NextResponse.json({
            success: true,
            data: updatedActivity,
            message: "活动已更新",
        });
    } catch (error) {
        console.error("更新活动失败:", error);
        return NextResponse.json(
            { error: "更新活动失败，请稍后重试" },
            { status: 500 }
        );
    }
}
