import type { ReactNode } from "react";
import type { Activity, Participant, PendingAction } from "./types";

export interface PendingActionConfig {
    title: string;
    description: ReactNode;
    confirmLabel: string;
    variant: "danger" | "gold";
    loading: boolean;
    requireConfirmText?: string;
    confirmInputLabel?: string;
    onConfirm: () => void;
}

interface PendingActionContext {
    pendingAction: PendingAction | null;
    activity: Activity;
    isScrubbed: boolean;
    isMatching: boolean;
    isPublishing: boolean;
    isScrubbing: boolean;
    kickingId: string | null;
    onRunMatching: () => void;
    onRunPublish: () => void;
    onRunScrub: () => void;
    onRunKick: (participant: Participant) => void;
}

/**
 * 将 pendingAction.type 的四类确认弹窗收口为单一配置产物：
 * 标题、描述、确认按钮、变体、loading、二次确认文本与执行动作。
 */
export function buildPendingActionConfig({
    pendingAction,
    activity,
    isScrubbed,
    isMatching,
    isPublishing,
    isScrubbing,
    kickingId,
    onRunMatching,
    onRunPublish,
    onRunScrub,
    onRunKick,
}: PendingActionContext): PendingActionConfig | null {
    if (!pendingAction) {
        return null;
    }

    const missingSent = Math.max(
        activity.progress.total - activity.progress.sentCount,
        0
    );
    const missingReceived = Math.max(
        activity.progress.total - activity.progress.receivedCount,
        0
    );

    switch (pendingAction.type) {
        case "match":
            return {
                title: "开始抽选？",
                description: (
                    <p>
                        抽选后报名将立即截止，所有参与者会获得随机送礼对象，匹配结果不可修改。
                    </p>
                ),
                confirmLabel: "确认抽选",
                variant: "gold",
                loading: isMatching,
                onConfirm: onRunMatching,
            };
        case "publish":
            return {
                title: "公开送礼人？",
                description: (
                    <div className="space-y-2">
                        <p>
                            公开后所有参与者都能看到自己的 Secret Santa
                            是谁，此操作不可逆。
                        </p>
                        {!isScrubbed &&
                            (missingSent > 0 || missingReceived > 0) && (
                                <p className="rounded-lg border border-amber-400/20 bg-amber-500/10 px-3 py-2 text-amber-200/90">
                                    当前尚有 {missingSent} 人未标记寄出、
                                    {missingReceived} 人未标记收到。现在公开不会阻止后续打卡，确定要公开吗？
                                </p>
                            )}
                    </div>
                ),
                confirmLabel: "确认公开",
                variant: "gold",
                loading: isPublishing,
                onConfirm: onRunPublish,
            };
        case "scrub":
            return {
                title: "永久清除敏感信息？",
                description: (
                    <div className="space-y-2">
                        <p>
                            将物理清空所有参与者的姓名、手机号、收货地址与社交账号，仅保留昵称、愿望、祝福与打卡时间，永久无法恢复。
                        </p>
                        <p className="text-red-200/90">
                            清除后活动进入祝福纪念模式，抽选、修改截止时间、修改备注与移除参与者将全部冻结。
                        </p>
                    </div>
                ),
                confirmLabel: "永久清除",
                variant: "danger",
                loading: isScrubbing,
                requireConfirmText: activity.name,
                confirmInputLabel: `请输入活动名称「${activity.name}」以确认`,
                onConfirm: onRunScrub,
            };
        case "kick":
            return {
                title: `移除 ${pendingAction.participant.nickname}？`,
                description: (
                    <p>
                        移除后对方将无法再通过原票根查看活动，服务端资料会被删除。
                    </p>
                ),
                confirmLabel: "确认移除",
                variant: "danger",
                loading: kickingId !== null,
                onConfirm: () => onRunKick(pendingAction.participant),
            };
    }
}
