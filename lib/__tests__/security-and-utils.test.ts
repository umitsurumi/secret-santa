import { describe, expect, it } from "vitest";
import { generateSecureKey, safeEqual } from "@/lib/security";
import { deriveTicketNumber, normalizeKey } from "@/lib/utils";

const KEY_BODY = "AbCdEf0123456789AbCd";

describe("generateSecureKey", () => {
    it("defaults to 24 alphanumeric characters", () => {
        const key = generateSecureKey();

        expect(key).toHaveLength(24);
        expect(key).toMatch(/^[A-Za-z0-9]{24}$/);
    });

    it("supports a custom length", () => {
        expect(generateSecureKey(32)).toMatch(/^[A-Za-z0-9]{32}$/);
    });

    it("does not repeat generated keys", () => {
        const keys = new Set(
            Array.from({ length: 50 }, () => generateSecureKey(24))
        );

        expect(keys.size).toBe(50);
    });
});

describe("safeEqual", () => {
    it("returns true for identical strings", () => {
        expect(safeEqual(KEY_BODY, KEY_BODY)).toBe(true);
        expect(safeEqual("", "")).toBe(true);
    });

    it("returns false for different strings of the same length", () => {
        expect(safeEqual("AbCdEf0123456789AbCd", "AbCdEf0123456789AbCe")).toBe(
            false
        );
    });

    it("returns false for different lengths without throwing", () => {
        expect(safeEqual("short", "a much longer value")).toBe(false);
        expect(safeEqual("", "a")).toBe(false);
    });
});

describe("normalizeKey", () => {
    it("trims surrounding whitespace and preserves key body case", () => {
        expect(normalizeKey(`  ${KEY_BODY}  `)).toBe(KEY_BODY);
    });

    it("removes every supported prefix", () => {
        expect(normalizeKey(`adm_${KEY_BODY}`)).toBe(KEY_BODY);
        expect(normalizeKey(`inv_${KEY_BODY}`)).toBe(KEY_BODY);
        expect(normalizeKey(`par_${KEY_BODY}`)).toBe(KEY_BODY);
    });

    it("removes prefixes case-insensitively and after trimming", () => {
        expect(normalizeKey(`  ADM_${KEY_BODY}  `)).toBe(KEY_BODY);
        expect(normalizeKey(`Inv_${KEY_BODY}`)).toBe(KEY_BODY);
        expect(normalizeKey(`PAR_${KEY_BODY}`)).toBe(KEY_BODY);
    });

    it("leaves unknown prefixes and prefixes inside the body untouched", () => {
        expect(normalizeKey(`xyz_${KEY_BODY}`)).toBe(`xyz_${KEY_BODY}`);
        expect(normalizeKey(`abc_adm_${KEY_BODY}`)).toBe(`abc_adm_${KEY_BODY}`);
    });
});

describe("deriveTicketNumber", () => {
    it("is deterministic for the same key", () => {
        expect(deriveTicketNumber(KEY_BODY)).toBe(deriveTicketNumber(KEY_BODY));
    });

    it("normalizes the key before hashing", () => {
        expect(deriveTicketNumber(` adm_${KEY_BODY} `)).toBe(
            deriveTicketNumber(KEY_BODY)
        );
    });

    it("always returns a three digit string", () => {
        const keys = [
            "",
            "A",
            KEY_BODY,
            `par_${KEY_BODY}`,
            "zzzzzzzzzzzzzzzzzzzzzzzz",
            "000000000000000000000000",
        ];

        for (const key of keys) {
            expect(deriveTicketNumber(key)).toMatch(/^\d{3}$/);
        }
    });
});
