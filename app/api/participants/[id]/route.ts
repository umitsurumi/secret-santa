import { NextRequest, NextResponse } from "next/server";
import {
    getAdminKeyFromRequest,
    getParticipantKeyFromRequest,
} from "@/lib/api-auth";
import {
    isNicknameConflict,
    lockUnscrubbedActivity,
} from "@/lib/api-guards";
import { prisma } from "@/lib/db";
import { encryptParticipantData } from "@/lib/encryption";
import { parseProfile } from "@/lib/participant-profile";
import { safeEqual } from "@/lib/security";
import { normalizeKey } from "@/lib/utils";

export async function PUT(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id } = await params;
        const participantId = normalizeKey(id ?? "");

        if (!participantId) {
            return NextResponse.json(
                { error: "缺少参与者 ID" },
                { status: 400 }
            );
        }

        const participantKey = getParticipantKeyFromRequest(request);

        if (!participantKey) {
            return NextResponse.json(
                { error: "缺少 Participant Key，请通过 X-Participant-Key Header 传递" },
                { status: 401 }
            );
        }

        let body: unknown;

        try {
            body = await request.json();
        } catch {
            return NextResponse.json(
                { error: "请求体不是合法的 JSON" },
                { status: 400 }
            );
        }

        const participant = await prisma.participant.findUnique({
            where: { id: participantId },
            include: {
                activity: {
                    select: {
                        id: true,
                        status: true,
                        scrubbedAt: true,
                    },
                },
            },
        });

        if (!participant) {
            return NextResponse.json(
                { error: "参与者不存在" },
                { status: 404 }
            );
        }

        if (!safeEqual(participantKey, participant.id)) {
            return NextResponse.json(
                { error: "Participant Key 无效" },
                { status: 403 }
            );
        }

        if (participant.activity.scrubbedAt !== null) {
            return NextResponse.json(
                { error: "活动敏感信息已清除，无法修改资料" },
                { status: 403 }
            );
        }

        if (participant.activity.status !== "OPEN") {
            return NextResponse.json(
                { error: "活动已抽选，无法修改资料" },
                { status: 403 }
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

        if (profile.nickname !== participant.nickname) {
            const existingParticipant = await prisma.participant.findUnique({
                where: {
                    activityId_nickname: {
                        activityId: participant.activityId,
                        nickname: profile.nickname,
                    },
                },
                select: { id: true },
            });

            if (existingParticipant) {
                return NextResponse.json(
                    { error: "该昵称在当前活动中已被使用，请换一个" },
                    { status: 409 }
                );
            }
        }

        const encryptedData = encryptParticipantData({
            realName: profile.realName,
            phone: profile.phone,
            address: profile.address,
        });

        // 同一事务内先锁 Activity（OPEN 且未擦除）再写参与者：
        // 阻断鉴权后并发抽选/擦除瞬间写入敏感资料
        const result = await prisma.$transaction(async (tx) => {
            const locked = await lockUnscrubbedActivity(
                tx,
                participant.activityId,
                "OPEN"
            );

            if (!locked) {
                return {
                    ok: false as const,
                    error: "活动已抽选或敏感信息已清除，无法修改资料",
                };
            }

            const updated = await tx.participant.updateMany({
                where: {
                    id: participant.id,
                    activity: { status: "OPEN", scrubbedAt: null },
                },
                data: {
                    nickname: profile.nickname,
                    socialAccount: profile.socialAccount,
                    ...encryptedData,
                    noteToSanta: profile.noteToSanta,
                    noteToTarget: profile.noteToTarget,
                },
            });

            if (updated.count === 0) {
                return {
                    ok: false as const,
                    error: "活动已抽选或敏感信息已清除，无法修改资料",
                };
            }

            return { ok: true as const };
        });

        if (!result.ok) {
            return NextResponse.json(
                { error: result.error },
                { status: 403 }
            );
        }

        return NextResponse.json({
            success: true,
            message: "资料已更新",
        });
    } catch (error) {
        if (isNicknameConflict(error)) {
            return NextResponse.json(
                { error: "该昵称在当前活动中已被使用，请换一个" },
                { status: 409 }
            );
        }

        console.error("更新参与者失败:", error);
        return NextResponse.json(
            { error: "更新资料失败，请稍后重试" },
            { status: 500 }
        );
    }
}

export async function DELETE(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id } = await params;
        const participantId = normalizeKey(id ?? "");

        if (!participantId) {
            return NextResponse.json(
                { error: "缺少参与者 ID" },
                { status: 400 }
            );
        }

        const adminKey = getAdminKeyFromRequest(request);
        const participantKey = getParticipantKeyFromRequest(request);

        if (!adminKey && !participantKey) {
            return NextResponse.json(
                {
                    error: "缺少鉴权信息，请通过 X-Admin-Key 或 X-Participant-Key Header 传递",
                },
                { status: 401 }
            );
        }

        const participant = await prisma.participant.findUnique({
            where: { id: participantId },
            include: {
                activity: {
                    select: {
                        adminKey: true,
                        status: true,
                        scrubbedAt: true,
                    },
                },
            },
        });

        if (!participant) {
            return NextResponse.json(
                { error: "参与者不存在" },
                { status: 404 }
            );
        }

        if (adminKey) {
            if (!safeEqual(adminKey, participant.activity.adminKey)) {
                return NextResponse.json(
                    { error: "Admin Key 无效" },
                    { status: 403 }
                );
            }
        } else if (participantKey) {
            if (!safeEqual(participantKey, participant.id)) {
                return NextResponse.json(
                    { error: "Participant Key 无效" },
                    { status: 403 }
                );
            }
        }

        if (
            participant.activity.status !== "OPEN" ||
            participant.activity.scrubbedAt !== null
        ) {
            return NextResponse.json(
                { error: "活动已抽选或敏感信息已清除，无法移除参与者" },
                { status: 403 }
            );
        }

        // 同一事务内先锁 Activity（OPEN 且未擦除）再删参与者：
        // 阻断鉴权后并发抽选/擦除打断已抽选的送礼环或残留资料
        const result = await prisma.$transaction(async (tx) => {
            const locked = await lockUnscrubbedActivity(
                tx,
                participant.activityId,
                "OPEN"
            );

            if (!locked) {
                return {
                    ok: false as const,
                    error: "活动已抽选或敏感信息已清除，无法移除参与者",
                };
            }

            const deleted = await tx.participant.deleteMany({
                where: {
                    id: participant.id,
                    activity: { status: "OPEN", scrubbedAt: null },
                },
            });

            if (deleted.count === 0) {
                return {
                    ok: false as const,
                    error: "活动已抽选或敏感信息已清除，无法移除参与者",
                };
            }

            return { ok: true as const };
        });

        if (!result.ok) {
            return NextResponse.json(
                { error: result.error },
                { status: 403 }
            );
        }

        return NextResponse.json({
            success: true,
            message: "参与者已移除",
        });
    } catch (error) {
        console.error("移除参与者失败:", error);
        return NextResponse.json(
            { error: "移除参与者失败，请稍后重试" },
            { status: 500 }
        );
    }
}
