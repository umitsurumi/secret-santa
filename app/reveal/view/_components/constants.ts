import type { ActivityStatus } from "./types";

export const LOCKED_TEXT = "🔒 敏感信息已清除";
export const DEFAULT_SENDER_NOTE = "祝你拥有一个美好的圣诞节！";

export const STATUS_LABELS: Record<ActivityStatus, string> = {
    OPEN: "报名中",
    MATCHED: "匹配已就绪",
    REVEALED: "送礼人已公开",
};
