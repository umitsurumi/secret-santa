import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
    decrypt,
    decryptParticipantData,
    encrypt,
    encryptParticipantData,
} from "@/lib/encryption";

const VALID_KEY = Buffer.alloc(32, 7).toString("base64");
const ORIGINAL_KEY = process.env.ENCRYPTION_KEY;

beforeEach(() => {
    process.env.ENCRYPTION_KEY = VALID_KEY;
});

afterEach(() => {
    if (ORIGINAL_KEY === undefined) {
        delete process.env.ENCRYPTION_KEY;
    } else {
        process.env.ENCRYPTION_KEY = ORIGINAL_KEY;
    }
});

describe("encrypt / decrypt", () => {
    it("uses a 12-byte IV and round-trips Unicode text", () => {
        const plaintext = "测试用户 phone-value-for-test some-test-address";
        const encrypted = encrypt(plaintext);
        const parts = encrypted.split(".");

        expect(parts).toHaveLength(3);
        expect(Buffer.from(parts[0], "base64")).toHaveLength(12);
        expect(decrypt(encrypted)).toBe(plaintext);
    });

    it("produces different ciphertext for the same plaintext", () => {
        const plaintext = "same input";

        expect(encrypt(plaintext)).not.toBe(encrypt(plaintext));
    });

    it("throws when the ciphertext is tampered", () => {
        const [iv, authTag, ciphertext] = encrypt("tamper me").split(".");
        const tampered = Buffer.from(ciphertext, "base64");
        tampered[0] ^= 0xff;

        expect(() =>
            decrypt(`${iv}.${authTag}.${tampered.toString("base64")}`)
        ).toThrow();
    });

    it("throws when the auth tag is tampered", () => {
        const [iv, authTag, ciphertext] = encrypt("tamper me").split(".");
        const tampered = Buffer.from(authTag, "base64");
        tampered[0] ^= 0xff;

        expect(() =>
            decrypt(`${iv}.${tampered.toString("base64")}.${ciphertext}`)
        ).toThrow();
    });

    it("throws on malformed payloads", () => {
        expect(() => decrypt("missing-parts")).toThrow();
        expect(() => decrypt("too.many.parts.here")).toThrow();
    });

    it("throws lazily when ENCRYPTION_KEY is missing", () => {
        const encrypted = encrypt("available before removal");
        delete process.env.ENCRYPTION_KEY;

        expect(() => encrypt("plaintext")).toThrow(/ENCRYPTION_KEY/);
        expect(() => decrypt(encrypted)).toThrow(/ENCRYPTION_KEY/);
    });

    it("throws lazily when ENCRYPTION_KEY does not decode to 32 bytes", () => {
        process.env.ENCRYPTION_KEY = "not-a-32-byte-key";

        expect(() => encrypt("plaintext")).toThrow(/32 bytes/);
    });
});

describe("participant helpers", () => {
    it("round-trips encrypted participant data", () => {
        const encrypted = encryptParticipantData({
            realName: "测试用户",
            phone: "phone-value-for-test",
            address: "some-test-address",
        });

        expect(decryptParticipantData(encrypted)).toEqual({
            realName: "测试用户",
            phone: "phone-value-for-test",
            address: "some-test-address",
        });
    });

    it("passes null and undefined sensitive fields through as null", () => {
        const encryptedName = encrypt("测试用户");

        expect(
            decryptParticipantData({
                realName: encryptedName,
                phone: null,
                address: undefined,
            })
        ).toEqual({ realName: "测试用户", phone: null, address: null });

        expect(
            decryptParticipantData({
                realName: null,
                phone: null,
                address: null,
            })
        ).toEqual({ realName: null, phone: null, address: null });
    });
});
