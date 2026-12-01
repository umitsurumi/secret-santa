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

        const activity = await prisma.activity.findUnique({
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
            return NextResponse.json(
                { error: "无效的活动邀请码" },
                { status: 404 }
            );
        }

        if (activity.scrubbedAt !== null) {
            return NextResponse.json(
                { error: "活动敏感信息已清除，无法报名" },
                { status: 403 }
            );
        }

        if (activity.status !== "OPEN") {
            return NextResponse.json(
                { error: "活动已停止报名" },
                { status: 403 }
            );
        }

        if (isActivityExpired(activity.deadline)) {
            return NextResponse.json(
                { error: "活动报名已截止" },
                { status: 403 }
            );
        }

        const existingParticipant = await prisma.participant.findUnique({
            where: {
                activityId_nickname: {
                    activityId: activity.id,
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

        const encryptedData = encryptParticipantData({
            realName: profile.realName,
            phone: profile.phone,
            address: profile.address,
        });

        const participant = await prisma.participant.create({
            data: {
                id: generateSecureKey(24),
                activityId: activity.id,
                nickname: profile.nickname,
                socialAccount: profile.socialAccount,
                ...encryptedData,
                noteToSanta: profile.noteToSanta,
                noteToTarget: profile.noteToTarget,
            },
        });

        return NextResponse.json({
            success: true,
            data: {
                participantKey: participant.id,
                nickname: participant.nickname,
                activityName: activity.name,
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
