import { CheckCircle2, Loader2, Shuffle, Unlock } from "lucide-react";
import type { Activity } from "./types";

interface ActionBarProps {
    activity: Activity;
    isScrubbed: boolean;
    isMatching: boolean;
    isPublishing: boolean;
    onStartMatching: () => void;
    onPublish: () => void;
}

export function ActionBar({
    activity,
    isScrubbed,
    isMatching,
    isPublishing,
    onStartMatching,
    onPublish,
}: ActionBarProps) {
    return (
        <div className="sticky bottom-0 z-20 border-t border-white/10 bg-[#0F172A] p-4">
            {activity.status === "OPEN" ? (
                isScrubbed ? (
                    <p className="text-center text-xs text-amber-200/80">
                        🔒 敏感信息已清除 · 活动已结束归档
                    </p>
                ) : (
                    <button
                        type="button"
                        onClick={onStartMatching}
                        disabled={
                            isMatching || activity.participants.length < 2
                        }
                        className="flex w-full items-center justify-center gap-2 rounded-xl bg-linear-to-r from-christmas-gold to-yellow-600 py-3 font-bold text-white shadow-lg transition-all hover:scale-[1.02] hover:shadow-xl disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        {isMatching ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                            <Shuffle className="h-4 w-4" />
                        )}
                        开始抽选
                    </button>
                )
            ) : activity.status === "MATCHED" ? (
                <button
                    type="button"
                    onClick={onPublish}
                    disabled={isPublishing}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/20 bg-[#1E293B] py-3 text-sm text-white transition-colors hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-60"
                >
                    {isPublishing ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                        <Unlock className="h-4 w-4" />
                    )}
                    公开送礼人
                </button>
            ) : (
                <div className="text-center">
                    <p className="flex items-center justify-center gap-2 text-xs font-bold text-green-400">
                        <CheckCircle2 className="h-4 w-4" />
                        活动已完全揭晓
                    </p>
                    <p className="mt-1 text-[10px] text-white/30">
                        所有参与者现在都可以看到他们的 Secret Santa 是谁。
                    </p>
                </div>
            )}
        </div>
    );
}
