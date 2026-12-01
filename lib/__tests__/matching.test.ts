import { describe, expect, it } from "vitest";
import { buildGiftCircle, validateMatches } from "@/lib/matching";

function participantIds(count: number): string[] {
    return Array.from(
        { length: count },
        (_, index) => `P${String(index).padStart(2, "0")}`
    );
}

describe("buildGiftCircle", () => {
    it.each([2, 3, 20])(
        "builds one valid gift circle for %i participants",
        (count) => {
            const ids = participantIds(count);
            const matches = buildGiftCircle(ids);

            expect(matches).toHaveLength(count);
            expect(matches.every((match) => match.participantId !== match.targetId)).toBe(
                true
            );
            expect(new Set(matches.map((match) => match.participantId)).size).toBe(
                count
            );
            expect(new Set(matches.map((match) => match.targetId))).toEqual(
                new Set(ids)
            );
            expect(validateMatches(matches)).toBe(true);
        }
    );

    it.each([0, 1])("throws for %i participants", (count) => {
        expect(() => buildGiftCircle(participantIds(count))).toThrow(
            /at least 2/i
        );
    });

    it("does not mutate the input array", () => {
        const ids = participantIds(5);
        const original = [...ids];

        buildGiftCircle(ids);

        expect(ids).toEqual(original);
    });
});

describe("validateMatches", () => {
    it("accepts a two-person circle", () => {
        expect(
            validateMatches([
                { participantId: "A", targetId: "B" },
                { participantId: "B", targetId: "A" },
            ])
        ).toBe(true);
    });

    it("accepts a three-person circle", () => {
        expect(
            validateMatches([
                { participantId: "A", targetId: "B" },
                { participantId: "B", targetId: "C" },
                { participantId: "C", targetId: "A" },
            ])
        ).toBe(true);
    });

    it("rejects an empty match list", () => {
        expect(validateMatches([])).toBe(false);
    });

    it("rejects a self-loop", () => {
        expect(
            validateMatches([
                { participantId: "A", targetId: "A" },
                { participantId: "B", targetId: "C" },
                { participantId: "C", targetId: "B" },
            ])
        ).toBe(false);
    });

    it("rejects two disconnected cycles", () => {
        expect(
            validateMatches([
                { participantId: "A", targetId: "B" },
                { participantId: "B", targetId: "A" },
                { participantId: "C", targetId: "D" },
                { participantId: "D", targetId: "C" },
            ])
        ).toBe(false);
    });

    it("rejects duplicate participants", () => {
        expect(
            validateMatches([
                { participantId: "A", targetId: "B" },
                { participantId: "A", targetId: "C" },
                { participantId: "C", targetId: "A" },
            ])
        ).toBe(false);
    });

    it("rejects a chain that does not close", () => {
        expect(
            validateMatches([
                { participantId: "A", targetId: "B" },
                { participantId: "B", targetId: "C" },
                { participantId: "C", targetId: "D" },
            ])
        ).toBe(false);
    });
});
