import { Edit2, Loader2, LogOut } from "lucide-react";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { formatDateTime, isActivityExpired } from "@/lib/utils";
import { TopBar } from "./top-bar";
import type { RevealData } from "./types";

interface OpenWaitViewProps {
    activity: RevealData["activity"];
    participant: RevealData["participant"];
    scrubbed: boolean;
    leaveOpen: boolean;
    isLeaving: boolean;
    onStartEditing: () => void;
    onLeaveOpen: () => void;
    onLeaveCancel: () => void;
    onLeaveConfirm: () => void;
}

export function OpenWaitView({
    activity,
    participant,
    scrubbed,
    leaveOpen,
    isLeaving,
    onStartEditing,
    onLeaveOpen,
    onLeaveCancel,
    onLeaveConfirm,
}: OpenWaitViewProps) {
    const deadlineDate = new Date(activity.deadline);

    return (
        <main className="min-h-screen bg-festive-gradient p-6">
            <div className="mx-auto w-full max-w-md">
                <TopBar />

                {scrubbed && (
                    <div className="mb-4 rounded-2xl border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-100">
                        🔒 本活动敏感信息已安全清除，当前为祝福纪念模式
                    </div>
                )}

                <div className="glass-panel rounded-2xl p-8 text-center">
                    <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-white/10">
                        <span className="text-4xl">{scrubbed ? "🔒" : "⏳"}</span>
                    </div>
                    <h1 className="mb-2 font-serif text-2xl font-bold text-white">
                        {scrubbed ? "活动已结束归档" : "等待圣诞老人"}
                    </h1>
                    <p className="text-sm leading-relaxed text-white/65">
                        {scrubbed
                            ? "活动已归档，敏感信息已永久清除，你的祝福与昵称会保留下来作纪念。"
                            : `活动「${activity.name}」正在报名中，房主尚未开始抽选。`}
                    </p>

                    {!scrubbed && (
                        <p className="mt-3 text-xs text-white/45">
                            {isActivityExpired(deadlineDate)
                                ? "报名已截止，正在等待房主抽选"
                                : `截止时间：${formatDateTime(deadlineDate)}`}
                        </p>
                    )}

                    {activity.description && (
                        <div className="mt-6 rounded-xl bg-black/20 p-4 text-left">
                            <p className="mb-1 text-[10px] uppercase tracking-widest text-white/40">
                                活动备注
                            </p>
                            <p className="whitespace-pre-wrap text-sm text-white/80">
                                {activity.description}
                            </p>
                        </div>
                    )}

                    <div className="mt-6 rounded-xl bg-black/20 p-4">
                        <p className="mb-1 text-[10px] uppercase tracking-widest text-white/40">
                            你的票根
                        </p>
                        <p className="font-medium text-white">
                            {participant.nickname}
                        </p>
                        {!scrubbed && participant.socialAccount && (
                            <p className="mt-1 text-xs text-white/45">
                                {participant.socialAccount}
                            </p>
                        )}
                    </div>

                    {!scrubbed && (
                        <div className="mt-6 flex gap-3">
                            <button
                                type="button"
                                onClick={onStartEditing}
                                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-white/10 py-2.5 text-sm font-medium text-white transition-colors hover:bg-white/20"
                            >
                                <Edit2 className="h-4 w-4" />
                                修改信息
                            </button>
                            <button
                                type="button"
                                onClick={onLeaveOpen}
                                disabled={isLeaving}
                                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-red-500/10 py-2.5 text-sm font-medium text-red-200 transition-colors hover:bg-red-500/20 disabled:opacity-60"
                            >
                                {isLeaving ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                    <LogOut className="h-4 w-4" />
                                )}
                                退出活动
                            </button>
                        </div>
                    )}
                </div>

                <ConfirmModal
                    open={leaveOpen}
                    title="确定退出活动？"
                    description="退出后将删除你在本活动中的报名资料，且无法恢复。"
                    confirmLabel="确认退出"
                    cancelLabel="再想想"
                    variant="danger"
                    loading={isLeaving}
                    onCancel={onLeaveCancel}
                    onConfirm={onLeaveConfirm}
                />
            </div>
        </main>
    );
}
