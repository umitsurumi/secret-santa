import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs));
}

/**
 * 密钥前缀定义
 */
export const KEY_PREFIXES = {
    ADMIN: "adm_",
    INVITE: "inv_",
    PARTICIPANT: "par_",
} as const;

export type KeyType = "admin" | "invite" | "participant";

const KEY_PREFIX_PATTERN = new RegExp(
    `^(?:${Object.values(KEY_PREFIXES).join("|")})`,
    "i"
);

/**
 * 为密钥添加前缀
 */
export function addKeyPrefix(key: string, type: KeyType): string {
    const prefix =
        KEY_PREFIXES[type.toUpperCase() as keyof typeof KEY_PREFIXES];
    // 如果已经包含前缀，直接返回
    if (key.startsWith(prefix)) {
        return key;
    }
    return `${prefix}${key}`;
}

/**
 * 规范化密钥：去除首尾空白与已知前缀（前缀大小写不敏感，保留 Key 本体大小写）
 */
export function normalizeKey(key: string): string {
    return key.trim().replace(KEY_PREFIX_PATTERN, "");
}

/**
 * 去除密钥前缀
 */
export function removeKeyPrefix(key: string): string {
    return normalizeKey(key);
}

/**
 * 检测密钥类型
 */
export function detectKeyType(key: string): KeyType | "unknown" {
    if (key.startsWith(KEY_PREFIXES.ADMIN)) return "admin";
    if (key.startsWith(KEY_PREFIXES.INVITE)) return "invite";
    if (key.startsWith(KEY_PREFIXES.PARTICIPANT)) return "participant";
    return "unknown";
}

/**
 * 验证密钥格式（支持带前缀的密钥）
 */
export function isValidKey(key: string): boolean {
    const keyWithoutPrefix = normalizeKey(key);
    return (
        keyWithoutPrefix.length >= 20 && /^[A-Za-z0-9]+$/.test(keyWithoutPrefix)
    );
}

/**
 * 基于参与者 Key 派生确定性票根编号（"000"–"999"）
 */
export function deriveTicketNumber(participantKey: string): string {
    const normalized = normalizeKey(participantKey);
    let hash = 2166136261;

    for (let i = 0; i < normalized.length; i++) {
        hash ^= normalized.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }

    return String((hash >>> 0) % 1000).padStart(3, "0");
}

/**
 * 格式化日期时间
 */
export function formatDateTime(date: Date): string {
    return new Intl.DateTimeFormat("zh-CN", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
    }).format(date);
}

/**
 * 检查活动是否已过期
 */
export function isActivityExpired(deadline: Date): boolean {
    return new Date() > deadline;
}
