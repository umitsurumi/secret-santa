import { NextRequest } from "next/server";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const scrubMock = vi.hoisted(() => ({
    scrubExpiredActivities: vi.fn()
}));

vi.mock("@/lib/scrub", () => scrubMock);

import { GET } from "@/app/api/cron/scrub/route";

const CRON_SECRET = "test-cron-secret";
const { CRON_SECRET: ORIGINAL_CRON_SECRET } = process.env;

function cronRequest(headers: Record<string, string> = {}) {
    return new NextRequest("http://localhost/api/cron/scrub", { headers });
}

beforeEach(() => {
    vi.clearAllMocks();
    process.env.CRON_SECRET = CRON_SECRET;
    scrubMock.scrubExpiredActivities.mockResolvedValue({
        scrubbedCount: 2,
        activityIds: ["act_a", "act_b"]
    });
});

afterAll(() => {
    if (ORIGINAL_CRON_SECRET === undefined) {
        delete process.env.CRON_SECRET;
    } else {
        process.env.CRON_SECRET = ORIGINAL_CRON_SECRET;
    }
});

describe("GET /api/cron/scrub 配置与鉴权", () => {
    it("未配置 CRON_SECRET 时返回 500 且不执行擦除", async () => {
        delete process.env.CRON_SECRET;

        const response = await GET(
            cronRequest({ authorization: `Bearer ${CRON_SECRET}` })
        );

        expect(response.status).toBe(500);
        expect(scrubMock.scrubExpiredActivities).not.toHaveBeenCalled();
    });

    it.each([
        ["缺少 Authorization", {}],
        ["非 Bearer 前缀", { authorization: `Basic ${CRON_SECRET}` }],
        ["Token 错误", { authorization: "Bearer wrong-secret" }],
        ["Bearer 后为空", { authorization: "Bearer " }]
    ])("%s 时返回 401 且不执行擦除", async (_label, headers) => {
        const response = await GET(cronRequest(headers));

        expect(response.status).toBe(401);
        expect(scrubMock.scrubExpiredActivities).not.toHaveBeenCalled();
    });
});

describe("GET /api/cron/scrub 执行", () => {
    it("Bearer Token 正确时按 30 天执行擦除并返回统计结果", async () => {
        const response = await GET(
            cronRequest({ authorization: `Bearer ${CRON_SECRET}` })
        );
        const data = (await response.json()) as {
            success: boolean;
            data: { scrubbedCount: number; activityIds: string[] };
        };

        expect(response.status).toBe(200);
        expect(scrubMock.scrubExpiredActivities).toHaveBeenCalledTimes(1);
        expect(scrubMock.scrubExpiredActivities).toHaveBeenCalledWith(30);
        expect(data).toEqual({
            success: true,
            data: { scrubbedCount: 2, activityIds: ["act_a", "act_b"] }
        });
    });
});
