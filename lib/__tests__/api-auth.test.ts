import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import {
    ADMIN_KEY_HEADER,
    PARTICIPANT_KEY_HEADER,
    getAdminKeyFromRequest,
    getParticipantKeyFromRequest,
} from "@/lib/api-auth";

const KEY_BODY = "AbCdEf0123456789AbCd";

function requestWith(headers: Record<string, string> = {}, query = "") {
    return new NextRequest(`http://localhost/api/test${query}`, { headers });
}

describe("getAdminKeyFromRequest", () => {
    it("exposes the canonical header name", () => {
        expect(ADMIN_KEY_HEADER).toBe("x-admin-key");
    });

    it("reads, trims and strips the prefix from the admin header", () => {
        expect(
            getAdminKeyFromRequest(
                requestWith({ "x-admin-key": `  adm_${KEY_BODY}  ` })
            )
        ).toBe(KEY_BODY);
    });

    it("returns null when the header is missing", () => {
        expect(getAdminKeyFromRequest(requestWith())).toBeNull();
    });

    it("returns null when the header only contains whitespace or a prefix", () => {
        expect(
            getAdminKeyFromRequest(requestWith({ "x-admin-key": "   " }))
        ).toBeNull();
        expect(
            getAdminKeyFromRequest(requestWith({ "x-admin-key": " adm_ " }))
        ).toBeNull();
    });

    it("never falls back to query parameters", () => {
        expect(
            getAdminKeyFromRequest(
                requestWith({}, `?adminKey=adm_${KEY_BODY}`)
            )
        ).toBeNull();
    });
});

describe("getParticipantKeyFromRequest", () => {
    it("exposes the canonical header name", () => {
        expect(PARTICIPANT_KEY_HEADER).toBe("x-participant-key");
    });

    it("reads, trims and strips the prefix from the participant header", () => {
        expect(
            getParticipantKeyFromRequest(
                requestWith({ "x-participant-key": ` par_${KEY_BODY} ` })
            )
        ).toBe(KEY_BODY);
    });

    it("does not read the admin header", () => {
        expect(
            getParticipantKeyFromRequest(
                requestWith({ "x-admin-key": KEY_BODY })
            )
        ).toBeNull();
    });

    it("never falls back to query parameters", () => {
        expect(
            getParticipantKeyFromRequest(
                requestWith({}, `?key=par_${KEY_BODY}`)
            )
        ).toBeNull();
    });
});
