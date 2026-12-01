import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@/lib/generated/prisma/client";
import type { ActivityStatus } from "@/lib/generated/prisma/enums";
import {
    getAdminKeyFromRequest,
    getParticipantKeyFromRequest,
} from "./api-auth";
import { prisma } from "./db";
import { safeEqual } from "./security";
import { normalizeKey } from "./utils";

const MISSING_ACTIVITY_ID_MESSAGE = "缺少活动 ID";
const MISSING_ADMIN_KEY_MESSAGE =
    "缺少 Admin Key，请通过 X-Admin-Key Header 传递";
const ACTIVITY_NOT_FOUND_MESSAGE = "活动不存在";
const INVALID_ADMIN_KEY_MESSAGE = "Admin Key 无效";
const MISSING_PARTICIPANT_KEY_MESSAGE =
    "缺少 Participant Key，请通过 X-Participant-Key Header 传递";

export type AdminActivityGuardResult<
    T extends Prisma.ActivitySelect & { adminKey: true },
> =
    | {
          ok: true;
          /** 归一化后的活动 ID */
          id: string;
          activity: Prisma.ActivityGetPayload<{ select: T }> & {
              adminKey: string;
          };
      }
    | { ok: false; response: NextResponse };

/**
 * 房主活动守卫：归一化活动 ID → 校验 Admin Key 存在 → 查询活动 →
 * safeEqual 校验 Key 归属。错误文案与状态码与原各路由保持一致。
 */
export async function requireAdminActivity<
    T extends Prisma.ActivitySelect & { adminKey: true },
>(
    request: NextRequest,
    rawId: string | undefined,
    select: T
): Promise<AdminActivityGuardResult<T>> {
    const id = normalizeKey(rawId ?? "");

    if (!id) {
        return {
            ok: false,
            response: NextResponse.json(
                { error: MISSING_ACTIVITY_ID_MESSAGE },
                { status: 400 }
            ),
        };
    }

    const adminKey = getAdminKeyFromRequest(request);

    if (!adminKey) {
        return {
            ok: false,
            response: NextResponse.json(
                { error: MISSING_ADMIN_KEY_MESSAGE },
                { status: 401 }
            ),
        };
    }

    const activity = (await prisma.activity.findUnique({
        where: { id },
        select,
    })) as (Prisma.ActivityGetPayload<{ select: T }> & {
        adminKey: string;
    }) | null;

    if (!activity) {
        return {
            ok: false,
            response: NextResponse.json(
                { error: ACTIVITY_NOT_FOUND_MESSAGE },
                { status: 404 }
            ),
        };
    }

    if (!safeEqual(adminKey, activity.adminKey)) {
        return {
            ok: false,
            response: NextResponse.json(
                { error: INVALID_ADMIN_KEY_MESSAGE },
                { status: 403 }
            ),
        };
    }

    return { ok: true, id, activity };
}

export type ParticipantKeyGuardResult =
    | { ok: true; participantKey: string }
    | { ok: false; response: NextResponse };

/**
 * 参与者 Key 守卫：仅负责从 Header 提取并返回统一的 401 响应，
 * 具体参与者查询与状态校验由各路由按需执行。
 */
export function requireParticipantKey(
    request: NextRequest
): ParticipantKeyGuardResult {
    const participantKey = getParticipantKeyFromRequest(request);

    if (!participantKey) {
        return {
            ok: false,
            response: NextResponse.json(
                { error: MISSING_PARTICIPANT_KEY_MESSAGE },
                { status: 401 }
            ),
        };
    }

    return { ok: true, participantKey };
}

/**
 * 昵称唯一约束冲突：仅将 Prisma P2002 识别为可映射的冲突错误。
 */
export function isNicknameConflict(error: unknown): boolean {
    return (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
    );
}

/**
 * 事务内锁定目标 Activity 并校验状态：no-op 写入会持有行锁，
 * 与并发抽选/擦除的 UPDATE 互斥；count === 1 表示仍满足状态且未擦除。
 */
export async function lockUnscrubbedActivity(
    tx: Prisma.TransactionClient,
    activityId: string,
    status: ActivityStatus | { in: ActivityStatus[] }
): Promise<boolean> {
    const locked = await tx.activity.updateMany({
        where: { id: activityId, status, scrubbedAt: null },
        data: { scrubbedAt: null },
    });

    return locked.count === 1;
}
