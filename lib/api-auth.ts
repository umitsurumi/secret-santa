import type { NextRequest } from "next/server";
import { normalizeKey } from "./utils";

/**
 * 鉴权 Header 常量（敏感 Key 仅允许从 HTTP Header 传递）
 */
export const ADMIN_KEY_HEADER = "x-admin-key";
export const PARTICIPANT_KEY_HEADER = "x-participant-key";

function getKeyFromHeader(request: NextRequest, header: string): string | null {
    const raw = request.headers.get(header);

    if (!raw) {
        return null;
    }

    const normalized = normalizeKey(raw);

    return normalized.length > 0 ? normalized : null;
}

/**
 * 读取并规范化房主 Admin Key；缺失或为空返回 null
 */
export function getAdminKeyFromRequest(request: NextRequest): string | null {
    return getKeyFromHeader(request, ADMIN_KEY_HEADER);
}

/**
 * 读取并规范化玩家 Participant Key；缺失或为空返回 null
 */
export function getParticipantKeyFromRequest(
    request: NextRequest
): string | null {
    return getKeyFromHeader(request, PARTICIPANT_KEY_HEADER);
}
