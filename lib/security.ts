import { randomInt, timingSafeEqual } from "node:crypto";

const KEY_CHARS =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

/**
 * 生成无模偏差的高熵随机串（默认 24 位，约 143-bit 熵）
 */
export function generateSecureKey(length: number = 24): string {
    let key = "";

    for (let i = 0; i < length; i++) {
        key += KEY_CHARS[randomInt(0, KEY_CHARS.length)];
    }

    return key;
}

/**
 * 恒定时间字符串比较
 */
export function safeEqual(a: string, b: string): boolean {
    if (Buffer.byteLength(a, "utf8") !== Buffer.byteLength(b, "utf8")) {
        return false;
    }

    return timingSafeEqual(Buffer.from(a, "utf8"), Buffer.from(b, "utf8"));
}
