import {
    Copy,
    Ghost,
    Key,
    Loader2,
    Share2,
    ShieldAlert,
    Trash2,
} from "lucide-react";
import { addKeyPrefix } from "@/lib/utils";
import type { Activity, Participant } from "./types";

interface ParticipantsTabProps {
    activity: Activity;
    isScrubbed: boolean;
    isMatched: boolean;
    canEditActivity: boolean;
    expandedParticipantId: string | null;
    kickingId: string | null;
    onToggleParticipant: (participantId: string) => void;
    onKick: (participant: Participant) => void;
    onCopy: (text: string, message: string) => void;
}

export function ParticipantsTab({
    activity,
    isScrubbed,
    isMatched,
    canEditActivity,
    expandedParticipantId,
    kickingId,
    onToggleParticipant,
    onKick,
    onCopy,
}: ParticipantsTabProps) {
    const sentCount = activity.progress.sentCount;
    const receivedCount = activity.progress.receivedCount;
    const total = activity.progress.total;
    const sentPercent = total > 0 ? (sentCount / total) * 100 : 0;
    const receivedPercent = total > 0 ? (receivedCount / total) * 100 : 0;

    return (
        <>
            {canEditActivity && (
                <div className="mb-4 rounded-xl border border-dashed border-white/20 bg-[#1E293B] p-4">
                    <p className="text-[10px] uppercase tracking-wider text-white/40">
                        公开邀请码
                    </p>
                    <div className="mt-1 flex items-center justify-between gap-2">
                        <code className="block max-w-[220px] truncate font-mono text-xl font-bold tracking-widest text-white">
                            {addKeyPrefix(activity.id, "invite")}
                        </code>
                        <div className="flex shrink-0 items-center gap-1">
                            <button
                                type="button"
                                onClick={() =>
                                    onCopy(
                                        addKeyPrefix(activity.id, "invite"),
                                        "邀请码已复制"
                                    )
                                }
                                title="复制邀请码"
                                aria-label="复制邀请码"
                                className="rounded bg-white/5 p-1.5 text-white/70 transition-colors hover:bg-white/10"
                            >
                                <Copy className="h-3.5 w-3.5" />
                            </button>
                            <button
                                type="button"
                                onClick={() =>
                                    onCopy(
                                        `${window.location.origin}/join/${addKeyPrefix(
                                            activity.id,
                                            "invite"
                                        )}`,
                                        "邀请链接已复制"
                                    )
                                }
                                title="复制邀请链接"
                                aria-label="复制邀请链接"
                                className="rounded-lg bg-white/5 p-2 text-white/70 transition-colors hover:bg-white/10"
                            >
                                <Share2 className="h-4 w-4" />
                            </button>
                        </div>
                    </div>
                    <p className="mt-1 text-[10px] text-white/30">
                        分享邀请码或完整链接给你的朋友加入活动。
                    </p>
                </div>
            )}

            {isMatched && (
                <div className="mb-4 rounded-xl border border-white/10 bg-[#1E293B] p-4">
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-xs text-white/60">
                            礼物进度
                        </span>
                        <span className="font-mono text-xs text-white/80">
                            已寄出 {sentCount}/{total} ·
                            已收到 {receivedCount}/{total}
                        </span>
                    </div>
                    <div className="mt-3 flex gap-3">
                        <div className="flex-1">
                            <div className="flex justify-between text-[10px] text-white/40">
                                <span>寄出</span>
                                <span>
                                    {sentCount}/{total}
                                </span>
                            </div>
                            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10">
                                <div
                                    className="h-full rounded-full bg-christmas-gold transition-all"
                                    style={{
                                        width: `${sentPercent}%`,
                                    }}
                                />
                            </div>
                        </div>
                        <div className="flex-1">
                            <div className="flex justify-between text-[10px] text-white/40">
                                <span>收到</span>
                                <span>
                                    {receivedCount}/{total}
                                </span>
                            </div>
                            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10">
                                <div
                                    className="h-full rounded-full bg-emerald-400 transition-all"
                                    style={{
                                        width: `${receivedPercent}%`,
                                    }}
                                />
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {activity.participants.length === 0 ? (
                <div className="py-10 text-center">
                    <Ghost className="mx-auto mb-2 h-8 w-8 text-white/20" />
                    <p className="text-xs text-white/30">等待玩家加入...</p>
                </div>
            ) : (
                activity.participants.map((participant) => (
                    <div
                        key={participant.id}
                        className="rounded-xl border border-white/5 bg-[#1E293B] p-3"
                    >
                        <div className="flex items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-3">
                                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-indigo-500/20 text-sm font-bold text-indigo-300">
                                    {participant.nickname
                                        .charAt(0)
                                        .toUpperCase()}
                                </div>
                                <div className="min-w-0">
                                    <div className="truncate text-sm font-medium text-white">
                                        {participant.nickname}
                                    </div>
                                    <div className="truncate text-[10px] text-white/40">
                                        {participant.socialAccount ??
                                            (isScrubbed
                                                ? "🔒 社交账号已清除"
                                                : "未填写社交账号")}
                                    </div>
                                    {isMatched && (
                                        <div className="mt-1 flex flex-wrap gap-1">
                                            <span
                                                className={`rounded px-1.5 py-0.5 text-[9px] ${
                                                    participant.sentAt
                                                        ? "bg-emerald-500/15 text-emerald-300"
                                                        : "bg-white/5 text-white/35"
                                                }`}
                                            >
                                                {participant.sentAt
                                                    ? "已寄出"
                                                    : "未寄出"}
                                            </span>
                                            <span
                                                className={`rounded px-1.5 py-0.5 text-[9px] ${
                                                    participant.receivedAt
                                                        ? "bg-sky-500/15 text-sky-300"
                                                        : "bg-white/5 text-white/35"
                                                }`}
                                            >
                                                {participant.receivedAt
                                                    ? "已收到"
                                                    : "未收到"}
                                            </span>
                                        </div>
                                    )}
                                </div>
                            </div>

                            <div className="flex shrink-0 items-center gap-1">
                                <button
                                    type="button"
                                    onClick={() =>
                                        onToggleParticipant(participant.id)
                                    }
                                    title="救援查看参与者密钥"
                                    aria-label={`查看 ${participant.nickname} 的救援密钥`}
                                    className={`rounded-lg p-2 transition-colors ${
                                        expandedParticipantId ===
                                        participant.id
                                            ? "bg-amber-400/10 text-amber-400"
                                            : "text-white/30 hover:text-amber-400"
                                    }`}
                                >
                                    <Key className="h-4 w-4" />
                                </button>
                                {canEditActivity && (
                                    <button
                                        type="button"
                                        onClick={() => onKick(participant)}
                                        disabled={kickingId !== null}
                                        title="移除参与者"
                                        aria-label={`移除 ${participant.nickname}`}
                                        className="rounded-lg p-2 text-white/30 transition-colors hover:bg-red-500/10 hover:text-red-400 disabled:opacity-50"
                                    >
                                        {kickingId === participant.id ? (
                                            <Loader2 className="h-4 w-4 animate-spin" />
                                        ) : (
                                            <Trash2 className="h-4 w-4" />
                                        )}
                                    </button>
                                )}
                            </div>
                        </div>

                        {expandedParticipantId === participant.id && (
                            <div className="mt-3 border-t border-white/5 pt-3">
                                <div className="flex items-center justify-between gap-2 rounded border border-amber-500/20 bg-black/40 p-3">
                                    <code className="truncate font-mono text-xs text-amber-500">
                                        {addKeyPrefix(
                                            participant.id,
                                            "participant"
                                        )}
                                    </code>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            onCopy(
                                                addKeyPrefix(
                                                    participant.id,
                                                    "participant"
                                                ),
                                                "参与者密钥已复制"
                                            )
                                        }
                                        className="shrink-0 rounded bg-white/5 px-2 py-1 text-[10px] text-white/60 transition-colors hover:text-white"
                                    >
                                        复制
                                    </button>
                                </div>
                                <p className="mt-2 flex items-center gap-1 text-[10px] text-white/30">
                                    <ShieldAlert className="h-3 w-3" />
                                    仅用于救援操作，请先验证对方身份；清除敏感信息后仍可找回纪念页凭证。
                                </p>
                            </div>
                        )}
                    </div>
                ))
            )}
        </>
    );
}
