import { Prisma } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import {
    getAdminKeyFromRequest,
    getParticipantKeyFromRequest,
} from "@/lib/api-auth";
import { prisma } from "@/lib/db";
import { encryptParticipantData } from "@/lib/encryption";
import { safeEqual } from "@/lib/security";
import { normalizeKey } from "@/lib/utils";

const REQUIRED_FIELDS = [
    "nickname",
    "realName",
    "phone",
    "address",
    "noteToSanta",
] as const;

interface ParticipantProfileInput {
    nickname: string;
    socialAccount: string | null;
    realName: string;
    phone: string;
    address: string;
    noteToSanta: string;
    noteToTarget: string | null;
}

/**
 * 解析并校验资料：必填字段 trim 后不可为空，选填字段空串统一转 null
 */
function parseProfile(
    body: unknown
): { data: ParticipantProfileInput } | { error: string } {
    if (!body || typeof body !== "object") {
        return { error: "请填写所有必填字段" };
    }

    const input = body as Record<string, unknown>;
    const values: Partial<Record<(typeof REQUIRED_FIELDS)[number], string>> = {};

    for (const field of REQUIRED_FIELDS) {
        const value = input[field];

        if (typeof value !== "string" || value.trim().length === 0) {
            return { error: "请填写所有必填字段" };
        }

        values[field] = value.trim();
    }

    const optional: {
        socialAccount: string | null;
        noteToTarget: string | null;
    } = { socialAccount: null, noteToTarget: null };

    for (const field of ["socialAccount", "noteToTarget"] as const) {
        const value = input[field];

        if (value === undefined || value === null) {
            continue;
        }

        if (typeof value !== "string") {
            return { error: "选填字段格式无效" };
        }

        optional[field] = value.trim() || null;
    }

    return {
        data: {
            nickname: values.nickname!,
            realName: values.realName!,
            phone: values.phone!,
            address: values.address!,
            noteToSanta: values.noteToSanta!,
            ...optional,
        },
    };
}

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

        await prisma.participant.update({
            where: { id: participant.id },
            data: {
                nickname: profile.nickname,
                socialAccount: profile.socialAccount,
                ...encryptedData,
                noteToSanta: profile.noteToSanta,
                noteToTarget: profile.noteToTarget,
            },
        });

        return NextResponse.json({
            success: true,
            message: "资料已更新",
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

        await prisma.participant.delete({
            where: { id: participant.id },
        });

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
