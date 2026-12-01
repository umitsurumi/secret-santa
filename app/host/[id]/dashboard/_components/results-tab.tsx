import { ArrowRight, EyeOff, Loader2 } from "lucide-react";
import type { MatchRow } from "./types";

interface ResultsTabProps {
    matches: MatchRow[] | null;
    isSpoilerMode: boolean;
    revealedMatchId: string | null;
    isLoadingMatches: boolean;
    onLoadMatches: () => void;
    onToggleSpoiler: () => void;
    onRevealMatch: (participantId: string | null) => void;
}

export function ResultsTab({
    matches,
    isSpoilerMode,
    revealedMatchId,
    isLoadingMatches,
    onLoadMatches,
    onToggleSpoiler,
    onRevealMatch,
}: ResultsTabProps) {
    return (
        <>
            {matches === null ? (
                <div className="rounded-xl border border-blue-500/20 bg-blue-500/10 p-5 text-center">
                    <EyeOff className="mx-auto mb-3 h-7 w-7 text-blue-300" />
                    <p className="text-sm text-blue-100">
                        为防剧透，匹配关系不会随页面自动加载
                    </p>
                    <p className="mt-1 text-xs text-blue-200/60">
                        确认周围没有参与者时，再手动解锁查看。
                    </p>
                    <button
                        type="button"
                        onClick={onLoadMatches}
                        disabled={isLoadingMatches}
                        className="mt-4 inline-flex items-center justify-center gap-2 rounded-xl bg-christmas-gold px-4 py-2.5 text-sm font-bold text-christmas-red transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                        {isLoadingMatches ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                            <EyeOff className="h-4 w-4" />
                        )}
                        加载并查看匹配结果
                    </button>
                </div>
            ) : (
                <>
                    <div className="mb-2 flex items-center justify-between px-1">
                        <span className="text-xs text-white/50">
                            共 {matches.length} 组匹配
                        </span>
                        <button
                            type="button"
                            onClick={onToggleSpoiler}
                            className="flex items-center gap-2 text-[10px] uppercase tracking-wider text-white/60 transition-colors hover:text-white"
                        >
                            防剧透：{isSpoilerMode ? "开" : "关"}
                            <span
                                className={`relative h-4 w-8 rounded-full transition-colors ${
                                    isSpoilerMode
                                        ? "bg-christmas-gold"
                                        : "bg-white/20"
                                }`}
                            >
                                <span
                                    className={`absolute top-0.5 h-3 w-3 rounded-full bg-white shadow-sm transition-all ${
                                        isSpoilerMode
                                            ? "left-4"
                                            : "left-0.5"
                                    }`}
                                />
                            </span>
                        </button>
                    </div>

                    {matches.length === 0 ? (
                        <div className="rounded-xl border border-white/10 bg-[#1E293B] p-6 text-center text-xs text-white/40">
                            暂无匹配关系
                        </div>
                    ) : (
                        <div className="space-y-2">
                            {matches.map((match) => {
                                const blurred =
                                    isSpoilerMode &&
                                    revealedMatchId !== match.participantId;
                                return (
                                    <div
                                        key={match.participantId}
                                        className="flex items-center justify-between gap-2 rounded-xl border border-white/5 bg-[#1E293B] p-3"
                                    >
                                        <div className="flex min-w-0 flex-1 items-center gap-2">
                                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/10 text-[10px] text-white">
                                                {match.participantNickname.charAt(
                                                    0
                                                )}
                                            </span>
                                            <span className="truncate text-sm font-medium text-white">
                                                {match.participantNickname}
                                            </span>
                                        </div>

                                        <ArrowRight className="h-4 w-4 shrink-0 text-white/20" />

                                        <button
                                            type="button"
                                            onClick={() =>
                                                onRevealMatch(
                                                    blurred
                                                        ? match.participantId
                                                        : null
                                                )
                                            }
                                            aria-label={`查看 ${match.participantNickname} 的送礼对象`}
                                            className="relative h-8 min-w-0 flex-1 overflow-hidden rounded bg-white/5"
                                        >
                                            <span
                                                className={`absolute inset-0 flex items-center justify-center text-sm font-bold text-white transition-all duration-300 ${
                                                    blurred ? "blur-md" : ""
                                                }`}
                                            >
                                                {match.targetNickname}
                                            </span>
                                            {blurred && (
                                                <span className="absolute inset-0 flex items-center justify-center">
                                                    <EyeOff className="h-3 w-3 text-white/30" />
                                                </span>
                                            )}
                                        </button>
                                    </div>
                                );
                            })}
                        </div>
                    )}

                    <p className="px-1 pt-1 text-[10px] text-white/25">
                        匹配关系仅在手动解锁后按需加载，不会出现在默认轮询响应中。
                    </p>
                </>
            )}
        </>
    );
}
