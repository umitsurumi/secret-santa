import crypto from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;

/**
 * 懒读取并校验 ENCRYPTION_KEY，避免无环境变量的构建阶段在模块导入时报错
 */
function getKeyBuffer(): Buffer {
    const encryptionKey = process.env.ENCRYPTION_KEY;

    if (!encryptionKey) {
        throw new Error("ENCRYPTION_KEY environment variable is not set");
    }

    const keyBuffer = Buffer.from(encryptionKey, "base64");
    if (keyBuffer.length !== 32) {
        throw new Error(
            "ENCRYPTION_KEY must be 32 bytes (256 bits) when base64 decoded"
        );
    }

    return keyBuffer;
}

/**
 * 加密敏感数据
 * @param text 要加密的文本
 * @returns base64编码的加密数据 (格式: iv.authTag.encryptedData)
 */
export function encrypt(text: string): string {
    const iv = crypto.randomBytes(IV_LENGTH);
    const cipher = crypto.createCipheriv(ALGORITHM, getKeyBuffer(), iv);

    let encrypted = cipher.update(text, "utf8", "base64");
    encrypted += cipher.final("base64");

    const authTag = cipher.getAuthTag();

    // 格式: iv.authTag.encryptedData
    return `${iv.toString("base64")}.${authTag.toString("base64")}.${encrypted}`;
}

/**
 * 解密数据
 * @param encryptedText base64编码的加密数据 (格式: iv.authTag.encryptedData)
 * @returns 解密后的文本
 */
export function decrypt(encryptedText: string): string {
    const parts = encryptedText.split(".");
    if (parts.length !== 3) {
        throw new Error("Invalid encrypted text format");
    }

    const iv = Buffer.from(parts[0], "base64");
    const authTag = Buffer.from(parts[1], "base64");

    if (iv.length !== IV_LENGTH || authTag.length !== AUTH_TAG_LENGTH) {
        throw new Error("Invalid encrypted text format");
    }

    const decipher = crypto.createDecipheriv(ALGORITHM, getKeyBuffer(), iv);
    decipher.setAuthTag(authTag);

    let decrypted = decipher.update(parts[2], "base64", "utf8");
    decrypted += decipher.final("utf8");

    return decrypted;
}

/**
 * 加密参与者敏感信息
 */
export function encryptParticipantData(data: {
    realName: string;
    phone: string;
    address: string;
}): {
    realName: string;
    phone: string;
    address: string;
} {
    return {
        realName: encrypt(data.realName),
        phone: encrypt(data.phone),
        address: encrypt(data.address),
    };
}

/**
 * 解密参与者敏感信息（擦除后的 null/undefined 字段透传为 null）
 */
export function decryptParticipantData(data: {
    realName: string | null | undefined;
    phone: string | null | undefined;
    address: string | null | undefined;
}): {
    realName: string | null;
    phone: string | null;
    address: string | null;
} {
    return {
        realName: data.realName ? decrypt(data.realName) : null,
        phone: data.phone ? decrypt(data.phone) : null,
        address: data.address ? decrypt(data.address) : null,
    };
}
