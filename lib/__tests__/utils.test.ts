import { describe, expect, it } from "vitest";
import { addKeyPrefix, normalizeKey, removeKeyPrefix } from "@/lib/utils";

describe("key prefix helpers", () => {
    it("adds the matching prefix for each key type", () => {
        expect(addKeyPrefix("ABC123", "admin")).toBe("adm_ABC123");
        expect(addKeyPrefix("ABC123", "invite")).toBe("inv_ABC123");
        expect(addKeyPrefix("ABC123", "participant")).toBe("par_ABC123");
    });

    it("keeps an already prefixed key unchanged", () => {
        expect(addKeyPrefix("adm_ABC123", "admin")).toBe("adm_ABC123");
    });

    it("removes known prefixes and leaves raw keys untouched", () => {
        expect(removeKeyPrefix("adm_ABC123")).toBe("ABC123");
        expect(removeKeyPrefix("inv_ABC123")).toBe("ABC123");
        expect(removeKeyPrefix("par_ABC123")).toBe("ABC123");
        expect(removeKeyPrefix("ABC123")).toBe("ABC123");
    });

    it("strips prefixes case-insensitively but keeps the key body case", () => {
        expect(normalizeKey("  ADM_AbC123  ")).toBe("AbC123");
        expect(normalizeKey("Inv_AbC123")).toBe("AbC123");
        expect(normalizeKey("PAR_AbC123")).toBe("AbC123");
        expect(normalizeKey("adm_ADM_ABC")).toBe("ADM_ABC");
    });
});
