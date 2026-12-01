import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { Prisma } from "@/lib/generated/prisma/client";
import { encryptParticipantData } from "@/lib/encryption";
import { parseProfile } from "@/lib/participant-profile";
import { generateSecureKey } from "@/lib/security";
import { isActivityExpired, normalizeKey } from "@/lib/utils";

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
        const { activityId } = (body ?? {}) as { activityId?: unknown };
        const normalizedActivityId =
            typeof activityId === "string" ? normalizeKey(activityId) : "";

        if (!normalizedActivityId) {
            return NextResponse.json(
                { error: "请填写所有必填字段" },
                { status: 400 }
            );
        }

        const parsed = parseProfile(body);

        if ("error" in parsed) {
            return NextResponse.json(
                { error: parsed.error },
                { status: 400 }
            );
        }

        const profile = parsed.data;

        const encryptedData = encryptParticipantData({
            realName: profile.realName,
            phone: profile.phone,
            address: profile.address,
        });

        const participantId = generateSecureKey(24);

        // 活动校验与创建放在同一事务，并在开头对 Activity 行加共享锁：
        // 与抽选/擦除对同一行的 UPDATE 互斥，避免校验通过后活动被并发抽选或擦除
        const result = await prisma.$transaction(async (tx) => {
            const lockedActivity = await tx.$queryRaw<Array<{ id: string }>>`
                SELECT id FROM "Activity" WHERE id = ${normalizedActivityId} FOR SHARE
            `;

            if (lockedActivity.length === 0) {
                return {
                    ok: false as const,
                    status: 404,
                    error: "无效的活动邀请码",
                };
            }

            const activity = await tx.activity.findUnique({
                where: { id: normalizedActivityId },
                select: {
                    id: true,
                    name: true,
                    status: true,
                    deadline: true,
                    scrubbedAt: true,
                },
            });

            if (!activity) {
                return {
                    ok: false as const,
                    status: 404,
                    error: "无效的活动邀请码",
                };
            }

            if (activity.scrubbedAt !== null) {
                return {
                    ok: false as const,
                    status: 403,
                    error: "活动敏感信息已清除，无法报名",
                };
            }

            if (activity.status !== "OPEN") {
                return {
                    ok: false as const,
                    status: 403,
                    error: "活动已停止报名",
                };
            }

            if (isActivityExpired(activity.deadline)) {
                return {
                    ok: false as const,
                    status: 403,
                    error: "活动报名已截止",
                };
            }

            const existingParticipant = await tx.participant.findUnique({
                where: {
                    activityId_nickname: {
                        activityId: activity.id,
                        nickname: profile.nickname,
                    },
                },
                select: { id: true },
            });

            if (existingParticipant) {
                return {
                    ok: false as const,
                    status: 409,
                    error: "该昵称在当前活动中已被使用，请换一个",
                };
            }

            const participant = await tx.participant.create({
                data: {
                    id: participantId,
                    activityId: activity.id,
                    nickname: profile.nickname,
                    socialAccount: profile.socialAccount,
                    ...encryptedData,
                    noteToSanta: profile.noteToSanta,
                    noteToTarget: profile.noteToTarget,
                },
            });

            return {
                ok: true as const,
                participantKey: participant.id,
                nickname: participant.nickname,
                activityName: activity.name,
            };
        });

        if (!result.ok) {
            return NextResponse.json(
                { error: result.error },
                { status: result.status }
            );
        }

        return NextResponse.json({
            success: true,
            data: {
                participantKey: result.participantKey,
                nickname: result.nickname,
                activityName: result.activityName,
            },
            message: "报名成功",
        });
    } catch (error) {
        if (
            error instanceof Prisma.PrismaClientKnownRequestError &&
            error.code === "P2002"
        ) {
            return NextResponse.json(
                { error: "该昵称在当前活动中已被使用，请换一个" },
                { status: 409 }
            );
        }

        console.error("报名失败:", error);
        return NextResponse.json(
            { error: "报名失败，请稍后重试" },
            { status: 500 }
        );
    }
}
