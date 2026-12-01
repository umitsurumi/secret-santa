import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
    getActiveParticipantKey,
    getHostSession,
    getParticipantSession,
    listHostSessions,
    listParticipantSessions,
    removeHostSession,
    removeParticipantSession,
    saveHostSession,
    saveParticipantSession,
    setActiveParticipantKey,
} from "@/lib/local-vault";

/**
 * 轻量内存版 Storage，避免引入 jsdom。
 * local-vault 只依赖 localStorage 的 getItem/setItem/removeItem 接口。
 */
class MemoryStorage {
    private store = new Map<string, string>();

    get length() {
        return this.store.size;
    }

    clear() {
        this.store.clear();
    }

    getItem(key: string) {
        return this.store.has(key) ? this.store.get(key)! : null;
    }

    key(index: number) {
        return Array.from(this.store.keys())[index] ?? null;
    }

    removeItem(key: string) {
        this.store.delete(key);
    }

    setItem(key: string, value: string) {
        this.store.set(key, value);
    }
}

const ACTIVITY_ID = "AbCdEf0123456789WxYzAbCd";
const ADMIN_KEY = "ZzYyXx9876543210AbCdEfGh";
const PARTICIPANT_KEY = "QqWwEe1122334455RrTtYyUu";

function hostItem(overrides: Partial<Parameters<typeof saveHostSession>[0]> = {}) {
    return {
        activityId: ACTIVITY_ID,
        adminKey: ADMIN_KEY,
        activityName: "2026 圣诞派对",
        savedAt: "2026-11-01T00:00:00.000Z",
        ...overrides,
    };
}

function participantItem(
    overrides: Partial<Parameters<typeof saveParticipantSession>[0]> = {}
) {
    return {
        participantKey: PARTICIPANT_KEY,
        nickname: "小麋鹿",
        activityId: ACTIVITY_ID,
        activityName: "2026 圣诞派对",
        savedAt: "2026-11-01T00:00:00.000Z",
        ...overrides,
    };
}

let storage: MemoryStorage;

beforeEach(() => {
    storage = new MemoryStorage();
    vi.stubGlobal("window", { localStorage: storage });
});

afterEach(() => {
    vi.unstubAllGlobals();
});

describe("local-vault 空仓库", () => {
    it("在没有任何记录时返回空列表与 null 指针", () => {
        expect(listHostSessions()).toEqual([]);
        expect(listParticipantSessions()).toEqual([]);
        expect(getHostSession(ACTIVITY_ID)).toBeNull();
        expect(getParticipantSession(PARTICIPANT_KEY)).toBeNull();
        expect(getActiveParticipantKey()).toBeNull();
    });

    it("没有 window（SSR）时读写都不抛错", () => {
        vi.unstubAllGlobals();

        expect(listHostSessions()).toEqual([]);
        expect(listParticipantSessions()).toEqual([]);
        expect(getActiveParticipantKey()).toBeNull();
        expect(() => saveHostSession(hostItem())).not.toThrow();
        expect(() => saveParticipantSession(participantItem())).not.toThrow();
        expect(() => setActiveParticipantKey(PARTICIPANT_KEY)).not.toThrow();
    });
});

describe("local-vault 保存与读取", () => {
    it("保存房主凭证后可按 activityId 读回", () => {
        saveHostSession(hostItem());

        expect(listHostSessions()).toHaveLength(1);
        expect(getHostSession(ACTIVITY_ID)).toMatchObject({
            activityId: ACTIVITY_ID,
            adminKey: ADMIN_KEY,
            activityName: "2026 圣诞派对",
            savedAt: "2026-11-01T00:00:00.000Z",
        });
    });

    it("保存玩家票根后可按 participantKey 读回", () => {
        saveParticipantSession(participantItem());

        expect(listParticipantSessions()).toHaveLength(1);
        expect(getParticipantSession(PARTICIPANT_KEY)).toMatchObject({
            participantKey: PARTICIPANT_KEY,
            nickname: "小麋鹿",
            activityId: ACTIVITY_ID,
            activityName: "2026 圣诞派对",
        });
    });

    it("未传 savedAt 时自动写入 ISO 时间", () => {
        const saved = saveHostSession({ ...hostItem(), savedAt: undefined });

        expect(Number.isNaN(Date.parse(saved.savedAt))).toBe(false);
    });
});

describe("local-vault 去重、置顶与归一化", () => {
    it("相同 activityId 再次保存时更新并置顶，不产生重复", () => {
        saveHostSession(hostItem({ activityName: "旧活动" }));
        saveHostSession(
            hostItem({
                activityId: "SecondActivity00000000",
                adminKey: "SecondAdminKey0000000000",
                activityName: "第二个活动",
                savedAt: "2026-11-02T00:00:00.000Z",
            })
        );
        saveHostSession(
            hostItem({
                activityName: "改名为新活动",
                savedAt: "2026-11-03T00:00:00.000Z",
            })
        );

        const hosts = listHostSessions();
        expect(hosts).toHaveLength(2);
        expect(hosts[0]).toMatchObject({
            activityId: ACTIVITY_ID,
            activityName: "改名为新活动",
            savedAt: "2026-11-03T00:00:00.000Z",
        });
        expect(hosts[1].activityId).toBe("SecondActivity00000000");
    });

    it("带前缀的 activityId/adminKey/participantKey 会归一化后存储并去重", () => {
        saveHostSession(
            hostItem({
                activityId: `inv_${ACTIVITY_ID}`,
                adminKey: `adm_${ADMIN_KEY}`,
            })
        );
        saveHostSession(
            hostItem({
                activityId: `  ${ACTIVITY_ID}  `,
                adminKey: ADMIN_KEY,
            })
        );

        expect(listHostSessions()).toHaveLength(1);
        expect(listHostSessions()[0].activityId).toBe(ACTIVITY_ID);
        expect(listHostSessions()[0].adminKey).toBe(ADMIN_KEY);

        saveParticipantSession(
            participantItem({ participantKey: `par_${PARTICIPANT_KEY}` })
        );
        saveParticipantSession(participantItem());

        expect(listParticipantSessions()).toHaveLength(1);
        expect(listParticipantSessions()[0].participantKey).toBe(
            PARTICIPANT_KEY
        );
    });

    it("按归一化后的键也能 get 到记录", () => {
        saveHostSession(hostItem());
        saveParticipantSession(participantItem());

        expect(getHostSession(`inv_${ACTIVITY_ID}`)).not.toBeNull();
        expect(getHostSession(`  ${ACTIVITY_ID} `)).not.toBeNull();
        expect(getParticipantSession(`par_${PARTICIPANT_KEY}`)).not.toBeNull();
    });

    it("玩家票根同样支持去重更新并置顶", () => {
        saveParticipantSession(participantItem({ nickname: "旧昵称" }));
        saveParticipantSession(
            participantItem({
                participantKey: "AnotherParticipant0000",
                nickname: "另一位玩家",
                savedAt: "2026-11-02T00:00:00.000Z",
            })
        );
        saveParticipantSession(
            participantItem({
                nickname: "新昵称",
                savedAt: "2026-11-03T00:00:00.000Z",
            })
        );

        const participants = listParticipantSessions();
        expect(participants).toHaveLength(2);
        expect(participants[0].nickname).toBe("新昵称");
        expect(participants[1].participantKey).toBe(
            "AnotherParticipant0000"
        );
    });
});

describe("local-vault 删除与激活指针", () => {
    it("removeHostSession 只删除指定活动", () => {
        saveHostSession(hostItem());
        saveHostSession(
            hostItem({
                activityId: "SecondActivity00000000",
                adminKey: "SecondAdminKey0000000000",
            })
        );

        removeHostSession(`inv_${ACTIVITY_ID}`);

        expect(getHostSession(ACTIVITY_ID)).toBeNull();
        expect(listHostSessions()).toHaveLength(1);
    });

    it("激活指针可读写，并在删除匹配票根时清空", () => {
        saveParticipantSession(participantItem());
        setActiveParticipantKey(`par_${PARTICIPANT_KEY}`);

        expect(getActiveParticipantKey()).toBe(PARTICIPANT_KEY);

        removeParticipantSession(PARTICIPANT_KEY);

        expect(getActiveParticipantKey()).toBeNull();
    });

    it("删除其他票根不会清空当前激活指针", () => {
        saveParticipantSession(participantItem());
        saveParticipantSession(
            participantItem({
                participantKey: "AnotherParticipant0000",
                nickname: "另一位玩家",
            })
        );
        setActiveParticipantKey(PARTICIPANT_KEY);

        removeParticipantSession("AnotherParticipant0000");

        expect(getActiveParticipantKey()).toBe(PARTICIPANT_KEY);
    });

    it("传入 null 可主动清空激活指针", () => {
        setActiveParticipantKey(PARTICIPANT_KEY);
        setActiveParticipantKey(null);

        expect(getActiveParticipantKey()).toBeNull();
    });
});

describe("local-vault 容错", () => {
    it("存储内容损坏时降级为空仓库且后续写入可恢复", () => {
        storage.setItem("secret_santa_vault_v1", "{not-json");

        expect(listHostSessions()).toEqual([]);
        expect(listParticipantSessions()).toEqual([]);
        expect(getActiveParticipantKey()).toBeNull();

        saveHostSession(hostItem());

        expect(listHostSessions()).toHaveLength(1);
    });

    it("存储内混入非法条目时跳过它们，不影响其他记录", () => {
        storage.setItem(
            "secret_santa_vault_v1",
            JSON.stringify({
                hosts: [null, { activityId: 42 }, hostItem()],
                participants: ["oops", participantItem()],
                activeParticipantKey: 123,
            })
        );

        expect(listHostSessions()).toHaveLength(1);
        expect(listParticipantSessions()).toHaveLength(1);
        expect(getActiveParticipantKey()).toBeNull();
        expect(() => saveHostSession(hostItem())).not.toThrow();
    });

    it("localStorage 抛错时不影响调用方", () => {
        const throwingStorage = {
            getItem: () => {
                throw new Error("privacy mode");
            },
            setItem: () => {
                throw new Error("quota exceeded");
            },
            removeItem: () => {
                throw new Error("privacy mode");
            },
        };
        vi.stubGlobal("window", { localStorage: throwingStorage });

        expect(listHostSessions()).toEqual([]);
        expect(() => saveHostSession(hostItem())).not.toThrow();
        expect(() => setActiveParticipantKey(PARTICIPANT_KEY)).not.toThrow();
    });
});
