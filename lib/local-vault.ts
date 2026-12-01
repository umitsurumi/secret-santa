import { normalizeKey } from "@/lib/utils";

/**
 * 本机多身份凭证仓库的 localStorage key。
 * 单 key 存储房主活动列表、玩家票根列表与当前激活票根指针。
 */
export const LOCAL_VAULT_STORAGE_KEY = "secret_santa_vault_v1";

export interface HostSession {
    activityId: string;
    adminKey: string;
    activityName: string;
    savedAt: string;
}

export interface ParticipantSession {
    participantKey: string;
    nickname: string;
    activityId?: string;
    activityName: string;
    savedAt: string;
}

export type HostSessionInput = Omit<HostSession, "savedAt"> & {
    savedAt?: string;
};

export type ParticipantSessionInput = Omit<ParticipantSession, "savedAt"> & {
    savedAt?: string;
};

interface VaultData {
    hosts: HostSession[];
    participants: ParticipantSession[];
    activeParticipantKey: string | null;
}

function emptyVault(): VaultData {
    return {
        hosts: [],
        participants: [],
        activeParticipantKey: null,
    };
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null;
}

function isHostSession(value: unknown): value is HostSession {
    return (
        isRecord(value) &&
        typeof value.activityId === "string" &&
        typeof value.adminKey === "string" &&
        typeof value.activityName === "string" &&
        typeof value.savedAt === "string"
    );
}

function isParticipantSession(value: unknown): value is ParticipantSession {
    return (
        isRecord(value) &&
        typeof value.participantKey === "string" &&
        typeof value.nickname === "string" &&
        typeof value.activityName === "string" &&
        typeof value.savedAt === "string" &&
        (value.activityId === undefined || typeof value.activityId === "string")
    );
}

function toHostSessions(value: unknown): HostSession[] {
    if (!Array.isArray(value)) {
        return [];
    }

    return value.filter(isHostSession).map((host) => ({
        activityId: normalizeKey(host.activityId),
        adminKey: normalizeKey(host.adminKey),
        activityName: host.activityName,
        savedAt: host.savedAt,
    }));
}

function toParticipantSessions(value: unknown): ParticipantSession[] {
    if (!Array.isArray(value)) {
        return [];
    }

    return value.filter(isParticipantSession).map((participant) => ({
        participantKey: normalizeKey(participant.participantKey),
        nickname: participant.nickname,
        activityId: participant.activityId
            ? normalizeKey(participant.activityId)
            : undefined,
        activityName: participant.activityName,
        savedAt: participant.savedAt,
    }));
}

/**
 * 读取仓库。SSR、隐私模式、数据损坏时统一降级为空仓库。
 */
function readVault(): VaultData {
    if (typeof window === "undefined") {
        return emptyVault();
    }

    try {
        const raw = window.localStorage.getItem(LOCAL_VAULT_STORAGE_KEY);
        if (!raw) {
            return emptyVault();
        }

        const parsed: unknown = JSON.parse(raw);
        if (!isRecord(parsed)) {
            return emptyVault();
        }

        return {
            hosts: toHostSessions(parsed.hosts),
            participants: toParticipantSessions(parsed.participants),
            activeParticipantKey:
                typeof parsed.activeParticipantKey === "string" &&
                parsed.activeParticipantKey.length > 0
                    ? normalizeKey(parsed.activeParticipantKey)
                    : null,
        };
    } catch {
        return emptyVault();
    }
}

/**
 * 写入仓库。失败时静默返回 false，绝不向调用方抛错。
 */
function writeVault(vault: VaultData): boolean {
    if (typeof window === "undefined") {
        return false;
    }

    try {
        window.localStorage.setItem(
            LOCAL_VAULT_STORAGE_KEY,
            JSON.stringify(vault)
        );
        return true;
    } catch {
        return false;
    }
}

function toSavedAt(savedAt?: string): string {
    return savedAt ?? new Date().toISOString();
}

export function listHostSessions(): HostSession[] {
    return readVault().hosts;
}

export function saveHostSession(item: HostSessionInput): HostSession {
    const entry: HostSession = {
        activityId: normalizeKey(item.activityId),
        adminKey: normalizeKey(item.adminKey),
        activityName: item.activityName,
        savedAt: toSavedAt(item.savedAt),
    };

    const vault = readVault();
    vault.hosts = [
        entry,
        ...vault.hosts.filter(
            (host) => normalizeKey(host.activityId) !== entry.activityId
        ),
    ];
    writeVault(vault);

    return entry;
}

export function getHostSession(activityId: string): HostSession | null {
    const target = normalizeKey(activityId);
    return (
        readVault().hosts.find(
            (host) => normalizeKey(host.activityId) === target
        ) ?? null
    );
}

export function removeHostSession(activityId: string): void {
    const target = normalizeKey(activityId);
    const vault = readVault();
    vault.hosts = vault.hosts.filter(
        (host) => normalizeKey(host.activityId) !== target
    );
    writeVault(vault);
}

export function listParticipantSessions(): ParticipantSession[] {
    return readVault().participants;
}

export function saveParticipantSession(
    item: ParticipantSessionInput
): ParticipantSession {
    const entry: ParticipantSession = {
        participantKey: normalizeKey(item.participantKey),
        nickname: item.nickname,
        activityId: item.activityId
            ? normalizeKey(item.activityId)
            : undefined,
        activityName: item.activityName,
        savedAt: toSavedAt(item.savedAt),
    };

    const vault = readVault();
    vault.participants = [
        entry,
        ...vault.participants.filter(
            (participant) =>
                normalizeKey(participant.participantKey) !==
                entry.participantKey
        ),
    ];
    writeVault(vault);

    return entry;
}

export function getParticipantSession(
    participantKey: string
): ParticipantSession | null {
    const target = normalizeKey(participantKey);
    return (
        readVault().participants.find(
            (participant) =>
                normalizeKey(participant.participantKey) === target
        ) ?? null
    );
}

export function removeParticipantSession(participantKey: string): void {
    const target = normalizeKey(participantKey);
    const vault = readVault();
    vault.participants = vault.participants.filter(
        (participant) =>
            normalizeKey(participant.participantKey) !== target
    );

    if (
        vault.activeParticipantKey &&
        normalizeKey(vault.activeParticipantKey) === target
    ) {
        vault.activeParticipantKey = null;
    }

    writeVault(vault);
}

export function getActiveParticipantKey(): string | null {
    return readVault().activeParticipantKey;
}

export function setActiveParticipantKey(key: string | null): void {
    const vault = readVault();
    vault.activeParticipantKey = key ? normalizeKey(key) || null : null;
    writeVault(vault);
}
