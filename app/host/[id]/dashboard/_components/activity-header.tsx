import Link from "next/link";
import { Clock, Edit, Loader2, Lock, Save, X } from "lucide-react";
import { formatDateTime } from "@/lib/utils";
import type { Activity, ActivityStatus } from "./types";

const STATUS_LABELS: Record<ActivityStatus, string> = {
    OPEN: "报名中",
    MATCHED: "已抽选",
    REVEALED: "已公开",
};

function toDatetimeLocal(iso: string): string {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) {
        return "";
    }
    const pad = (value: number) => String(value).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
        date.getDate()
    )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

interface ActivityHeaderProps {
    activity: Activity;
    isScrubbed: boolean;
    canEditActivity: boolean;
    isEditingDeadline: boolean;
    deadlineInput: string;
    isSavingDeadline: boolean;
    onDeadlineInputChange: (value: string) => void;
    onStartEditing: () => void;
    onCancelEditing: () => void;
    onSaveDeadline: () => void;
}

export function ActivityHeader({
    activity,
    isScrubbed,
    canEditActivity,
    isEditingDeadline,
    deadlineInput,
    isSavingDeadline,
    onDeadlineInputChange,
    onStartEditing,
    onCancelEditing,
    onSaveDeadline,
}: ActivityHeaderProps) {
    return (
        <div className="z-20 border-b border-white/10 bg-[#1E293B]/50 px-6 pb-4 pt-8 backdrop-blur">
            <div className="mb-2 flex items-center justify-between">
                <Link
                    href="/"
                    className="flex items-center gap-1 text-xs text-white/50 transition-colors hover:text-white"
                >
                    ← 退出
                </Link>
                <div className="flex items-center gap-2">
                    {isScrubbed && (
                        <span className="inline-flex items-center gap-1 rounded border border-amber-400/30 bg-amber-500/10 px-2 py-0.5 text-[10px] text-amber-300">
                            <Lock className="h-3 w-3" />
                            敏感信息已清除
                        </span>
                    )}
                    <span
                        className={`rounded border px-2 py-0.5 text-[10px] ${
                            activity.status === "OPEN"
                                ? "border-green-500/30 bg-green-500/10 text-green-400"
                                : activity.status === "MATCHED"
                                  ? "border-blue-500/30 bg-blue-500/10 text-blue-400"
                                  : "border-yellow-500/30 bg-yellow-500/10 text-yellow-400"
                        }`}
                    >
                        {STATUS_LABELS[activity.status]}
                    </span>
                </div>
            </div>

            <h2 className="truncate pr-4 text-lg font-bold text-white">
                {activity.name}
            </h2>

            {isEditingDeadline && canEditActivity ? (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                    <input
                        type="datetime-local"
                        value={deadlineInput}
                        onChange={(event) =>
                            onDeadlineInputChange(event.target.value)
                        }
                        className="rounded-lg border border-white/10 bg-black/30 px-2 py-1.5 text-xs text-white outline-none focus:border-christmas-gold"
                    />
                    <button
                        type="button"
                        onClick={onSaveDeadline}
                        disabled={isSavingDeadline}
                        className="inline-flex items-center gap-1 rounded-lg bg-christmas-gold px-2.5 py-1.5 text-xs font-bold text-christmas-red disabled:opacity-60"
                    >
                        {isSavingDeadline ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                            <Save className="h-3 w-3" />
                        )}
                        保存
                    </button>
                    <button
                        type="button"
                        onClick={onCancelEditing}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-white/60"
                    >
                        <X className="h-3 w-3" />
                        取消
                    </button>
                </div>
            ) : (
                <div className="mt-1 flex items-center gap-2 text-xs text-white/40">
                    <Clock className="h-3 w-3" />
                    <span>
                        截止时间：
                        {formatDateTime(new Date(activity.deadline))}
                    </span>
                    {canEditActivity && (
                        <button
                            type="button"
                            onClick={() => {
                                onDeadlineInputChange(
                                    toDatetimeLocal(activity.deadline)
                                );
                                onStartEditing();
                            }}
                            title="修改截止时间"
                            aria-label="修改截止时间"
                            className="rounded p-0.5 text-white/40 transition-colors hover:bg-white/10 hover:text-white"
                        >
                            <Edit className="h-3 w-3" />
                        </button>
                    )}
                </div>
            )}

            {isScrubbed && (
                <p className="mt-2 text-[11px] text-amber-200/70">
                    🔒 敏感信息已清除，活动已进入祝福纪念模式
                </p>
            )}
        </div>
    );
}
