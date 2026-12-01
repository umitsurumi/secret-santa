export const REQUIRED_FIELDS = [
    "nickname",
    "realName",
    "phone",
    "address",
    "noteToSanta",
] as const;

export interface ParticipantProfileInput {
    nickname: string;
    socialAccount: string | null;
    realName: string;
    phone: string;
    address: string;
    noteToSanta: string;
    noteToTarget: string | null;
}

/**
 * 解析并校验资料：必填字段 trim 后不可为空，选填字段空串统一转 null
 */
export function parseProfile(
    body: unknown
): { data: ParticipantProfileInput } | { error: string } {
    if (!body || typeof body !== "object") {
        return { error: "请填写所有必填字段" };
    }

    const input = body as Record<string, unknown>;
    const values: Partial<Record<(typeof REQUIRED_FIELDS)[number], string>> = {};

    for (const field of REQUIRED_FIELDS) {
        const value = input[field];

        if (typeof value !== "string" || value.trim().length === 0) {
            return { error: "请填写所有必填字段" };
        }

        values[field] = value.trim();
    }

    const optional: {
        socialAccount: string | null;
        noteToTarget: string | null;
    } = { socialAccount: null, noteToTarget: null };

    for (const field of ["socialAccount", "noteToTarget"] as const) {
        const value = input[field];

        if (value === undefined || value === null) {
            continue;
        }

        if (typeof value !== "string") {
            return { error: "选填字段格式无效" };
        }

        optional[field] = value.trim() || null;
    }

    return {
        data: {
            nickname: values.nickname!,
            realName: values.realName!,
            phone: values.phone!,
            address: values.address!,
            noteToSanta: values.noteToSanta!,
            ...optional,
        },
    };
}
