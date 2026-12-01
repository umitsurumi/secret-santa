"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
    ArrowRight,
    CheckCircle2,
    Clock,
    Copy,
    Edit,
    EyeOff,
    Ghost,
    Key,
    Loader2,
    Lock,
    Save,
    Share2,
    ShieldAlert,
    Shuffle,
    Trash2,
    Unlock,
    X,
} from "lucide-react";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { useToast } from "@/components/ui/toast";
import { copyToClipboard } from "@/lib/clipboard";
import {
    getHostSession,
    removeHostSession,
    saveHostSession,
} from "@/lib/local-vault";
import { addKeyPrefix, formatDateTime, normalizeKey } from "@/lib/utils";

type ActivityStatus = "OPEN" | "MATCHED" | "REVEALED";

interface Participant {
    id: string;
    nickname: string;
    socialAccount: string | null;
    sentAt: string | null;
    receivedAt: string | null;
    createdAt: string;
}

interface Progress {
    total: number;
    sentCount: number;
    receivedCount: number;
}

interface Activity {
    id: string;
    name: string;
    description: string | null;
    status: ActivityStatus;
    deadline: string;
    scrubbedAt: string | null;
    createdAt: string;
    participants: Participant[];
    progress: Progress;
}

interface MatchRow {
    participantId: string;
    participantNickname: string;
    targetId: string;
    targetNickname: string;
}

type PendingAction =
    | { type: "match" }
    | { type: "publish" }
    | { type: "scrub" }
    | { type: "kick"; participant: Participant };

interface ApiEnvelope<T> {
    success?: boolean;
    error?: string;
    data?: T;
}

const STATUS_LABELS: Record<ActivityStatus, string> = {
    OPEN: "报名中",
    MATCHED: "已抽选",
    REVEALED: "已公开",
};

const KEY_ACTIVITY_MISMATCH_MESSAGE =
    "该 Admin Key 属于其他活动，请核对后重试";

function getErrorMessage(error: unknown): string {
    return error instanceof Error ? error.message : "操作失败，请稍后重试";
}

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

export default function HostDashboard() {
    const params = useParams<{ id: string }>();
    const router = useRouter();
    const toast = useToast();
    const activityId = normalizeKey(
        typeof params.id === "string" ? params.id : ""
    );

    const [keyReady, setKeyReady] = useState(false);
    const [adminKey, setAdminKey] = useState("");
    const [hasKey, setHasKey] = useState(false);
    const [keyInput, setKeyInput] = useState("");
    const [isVerifyingKey, setIsVerifyingKey] = useState(false);

    const [activity, setActivity] = useState<Activity | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const [activeTab, setActiveTab] = useState<"participants" | "results">(
        "participants"
    );
    const [expandedParticipantId, setExpandedParticipantId] = useState<
        string | null
    >(null);
    const [isSpoilerMode, setIsSpoilerMode] = useState(true);
    const [revealedMatchId, setRevealedMatchId] = useState<string | null>(null);
    const [matches, setMatches] = useState<MatchRow[] | null>(null);
    const [isLoadingMatches, setIsLoadingMatches] = useState(false);

    const [pendingAction, setPendingAction] = useState<PendingAction | null>(
        null
    );
    const [isMatching, setIsMatching] = useState(false);
    const [isPublishing, setIsPublishing] = useState(false);
    const [isScrubbing, setIsScrubbing] = useState(false);
    const [kickingId, setKickingId] = useState<string | null>(null);

    const [isEditingDeadline, setIsEditingDeadline] = useState(false);
    const [deadlineInput, setDeadlineInput] = useState("");
    const [isSavingDeadline, setIsSavingDeadline] = useState(false);
    const [isEditingDescription, setIsEditingDescription] = useState(false);
    const [editedDescription, setEditedDescription] = useState("");
    const [isUpdatingDescription, setIsUpdatingDescription] = useState(false);

    const didInitRef = useRef(false);
    const syncedSessionRef = useRef<string | null>(null);

    useEffect(() => {
        if (didInitRef.current) {
            return;
        }
        didInitRef.current = true;

        const fromUrl =
            typeof window !== "undefined"
                ? new URLSearchParams(window.location.search).get("adminKey")
                : null;

        if (fromUrl !== null) {
            const normalized = normalizeKey(fromUrl);
            if (normalized) {
                // 先仅写入内存状态，待接口校验活动归属后再落本机缓存
                setAdminKey(normalized);
                setHasKey(true);
            } else {
                toast.error("地址栏中的 Admin Key 无效");
            }
            router.replace(`/host/${activityId}/dashboard`);
        } else {
            const session = getHostSession(activityId);
            if (session) {
                setAdminKey(session.adminKey);
                setHasKey(true);
            }
        }

        setKeyReady(true);
    }, [activityId, router, toast]);

    const fetchActivityData = useCallback(
        async (options?: { silent?: boolean }) => {
            if (!adminKey) {
                return;
            }

            try {
                const res = await fetch("/api/activities", {
                    headers: { "X-Admin-Key": adminKey },
                    cache: "no-store",
                });
                const payload = (await res.json().catch(() => null)) as
                    | ApiEnvelope<Activity>
                    | null;

                if (!res.ok || !payload?.success || !payload.data) {
                    throw new Error(payload?.error || "加载活动失败");
                }

                const next = payload.data;

                if (normalizeKey(next.id) !== activityId) {
                    // Key 属于其他活动：不落缓存、不渲染错位活动，并清理失效 Key 状态
                    const stored = getHostSession(activityId);
                    if (
                        stored &&
                        normalizeKey(stored.adminKey) === normalizeKey(adminKey)
                    ) {
                        removeHostSession(activityId);
                    }
                    setActivity(null);
                    setAdminKey("");
                    setHasKey(false);
                    setMatches(null);
                    setRevealedMatchId(null);
                    toast.error(KEY_ACTIVITY_MISMATCH_MESSAGE);
                    return;
                }

                setActivity(next);
                setError("");

                const sessionFingerprint = `${next.id}:${next.name}:${adminKey}`;
                if (syncedSessionRef.current !== sessionFingerprint) {
                    syncedSessionRef.current = sessionFingerprint;
                    saveHostSession({
                        activityId: next.id,
                        adminKey,
                        activityName: next.name,
                    });
                }
            } catch (err) {
                if (!options?.silent) {
                    setError(getErrorMessage(err));
                }
            } finally {
                if (!options?.silent) {
                    setLoading(false);
                }
            }
        },
        [activityId, adminKey, toast]
    );

    useEffect(() => {
        if (!hasKey || !adminKey) {
            return;
        }
        setLoading(true);
        void fetchActivityData();
    }, [hasKey, adminKey, fetchActivityData]);

    useEffect(() => {
        if (
            !hasKey ||
            !adminKey ||
            activity?.status !== "OPEN" ||
            activity.scrubbedAt !== null
        ) {
            return;
        }

        let timer: ReturnType<typeof setInterval> | null = null;

        const stop = () => {
            if (timer !== null) {
                clearInterval(timer);
                timer = null;
            }
        };

        const start = () => {
            if (timer !== null) {
                return;
            }
            timer = setInterval(() => {
                if (document.visibilityState === "visible") {
                    void fetchActivityData({ silent: true });
                }
            }, 5000);
        };

        const handleVisibility = () => {
            if (document.visibilityState === "visible") {
                void fetchActivityData({ silent: true });
                start();
            } else {
                stop();
            }
        };

        if (document.visibilityState === "visible") {
            start();
        }
        document.addEventListener("visibilitychange", handleVisibility);

        return () => {
            stop();
            document.removeEventListener("visibilitychange", handleVisibility);
        };
    }, [
        hasKey,
        adminKey,
        activity?.status,
        activity?.scrubbedAt,
        fetchActivityData,
    ]);

    const handleCopy = async (text: string, message: string) => {
        const copied = await copyToClipboard(text);
        if (copied) {
            toast.success(message);
        } else {
            toast.error("复制失败，请手动选择文本复制");
        }
    };

    const handleVerifyKey = async (event: React.FormEvent) => {
        event.preventDefault();
        const normalized = normalizeKey(keyInput);

        if (!normalized) {
            toast.error("请输入 Admin Key");
            return;
        }

        setIsVerifyingKey(true);
        try {
            const res = await fetch("/api/activities", {
                headers: { "X-Admin-Key": normalized },
                cache: "no-store",
            });
            const payload = (await res.json().catch(() => null)) as
                | ApiEnvelope<Activity>
                | null;

            if (!res.ok || !payload?.success || !payload.data) {
                throw new Error(payload?.error || "Admin Key 无效");
            }

            if (normalizeKey(payload.data.id) !== activityId) {
                toast.error(KEY_ACTIVITY_MISMATCH_MESSAGE);
                return;
            }

            saveHostSession({
                activityId,
                adminKey: normalized,
                activityName: payload.data.name,
            });
            setAdminKey(normalized);
            setHasKey(true);
            setLoading(true);
            setKeyInput("");
            setError("");
            setMatches(null);
            setRevealedMatchId(null);
            setIsSpoilerMode(true);
        } catch (err) {
            toast.error(getErrorMessage(err));
        } finally {
            setIsVerifyingKey(false);
        }
    };

    const handleResetKey = () => {
        removeHostSession(activityId);
        setActivity(null);
        setAdminKey("");
        setHasKey(false);
        setError("");
        setKeyInput("");
        setMatches(null);
        setRevealedMatchId(null);
        setIsSpoilerMode(true);
    };

    const handleStartMatching = () => {
        if (!activity) {
            return;
        }
        if (activity.participants.length < 2) {
            toast.info("至少需要 2 名参与者才能抽选");
            return;
        }
        setPendingAction({ type: "match" });
    };

    const runMatching = async () => {
        if (!activity) {
            return;
        }
        setIsMatching(true);
        try {
            const res = await fetch(`/api/activities/${activity.id}/match`, {
                method: "POST",
                headers: { "X-Admin-Key": adminKey },
            });
            const payload = (await res.json().catch(() => null)) as
                | ApiEnvelope<unknown>
                | null;

            if (!res.ok || !payload?.success) {
                throw new Error(payload?.error || "抽选失败");
            }

            toast.success("抽选完成，已生成新的送礼关系");
            setPendingAction(null);
            setMatches(null);
            setRevealedMatchId(null);
            setIsSpoilerMode(true);
            setActiveTab("results");
            await fetchActivityData();
        } catch (err) {
            toast.error(getErrorMessage(err));
        } finally {
            setIsMatching(false);
        }
    };

    const runPublish = async () => {
        if (!activity) {
            return;
        }
        setIsPublishing(true);
        try {
            const res = await fetch(`/api/activities/${activity.id}`, {
                method: "PATCH",
                headers: {
                    "Content-Type": "application/json",
                    "X-Admin-Key": adminKey,
                },
                body: JSON.stringify({ status: "REVEALED" }),
            });
            const payload = (await res.json().catch(() => null)) as
                | ApiEnvelope<unknown>
                | null;

            if (!res.ok || !payload?.success) {
                throw new Error(payload?.error || "公开送礼人失败");
            }

            toast.success("已公开送礼人");
            setPendingAction(null);
            await fetchActivityData();
        } catch (err) {
            toast.error(getErrorMessage(err));
        } finally {
            setIsPublishing(false);
        }
    };

    const runScrub = async () => {
        if (!activity) {
            return;
        }
        setIsScrubbing(true);
        try {
            const res = await fetch(`/api/activities/${activity.id}/scrub`, {
                method: "POST",
                headers: { "X-Admin-Key": adminKey },
            });
            const payload = (await res.json().catch(() => null)) as
                | ApiEnvelope<unknown>
                | null;

            if (!res.ok || !payload?.success) {
                throw new Error(payload?.error || "清除敏感信息失败");
            }

            toast.success("敏感信息已清除，活动进入祝福纪念模式");
            setPendingAction(null);
            setIsEditingDeadline(false);
            setIsEditingDescription(false);
            await fetchActivityData();
        } catch (err) {
            toast.error(getErrorMessage(err));
        } finally {
            setIsScrubbing(false);
        }
    };

    const runKick = async (participant: Participant) => {
        setKickingId(participant.id);
        try {
            const res = await fetch(
                `/api/participants/${participant.id}`,
                {
                    method: "DELETE",
                    headers: { "X-Admin-Key": adminKey },
                }
            );
            const payload = (await res.json().catch(() => null)) as
                | ApiEnvelope<unknown>
                | null;

            if (!res.ok || !payload?.success) {
                throw new Error(payload?.error || "移除参与者失败");
            }

            toast.success(`已移除 ${participant.nickname}`);
            setPendingAction(null);
            await fetchActivityData();
        } catch (err) {
            toast.error(getErrorMessage(err));
        } finally {
            setKickingId(null);
        }
    };

    const handleConfirmAction = () => {
        if (!pendingAction) {
            return;
        }

        switch (pendingAction.type) {
            case "match":
                void runMatching();
                break;
            case "publish":
                void runPublish();
                break;
            case "scrub":
                void runScrub();
                break;
            case "kick":
                void runKick(pendingAction.participant);
                break;
        }
    };

    const handleSaveDeadline = async () => {
        if (!activity) {
            return;
        }
        if (!deadlineInput) {
            toast.error("请选择新的截止时间");
            return;
        }

        const nextDeadline = new Date(deadlineInput);
        if (Number.isNaN(nextDeadline.getTime())) {
            toast.error("截止时间格式无效");
            return;
        }

        setIsSavingDeadline(true);
        try {
            const res = await fetch(`/api/activities/${activity.id}`, {
                method: "PATCH",
                headers: {
                    "Content-Type": "application/json",
                    "X-Admin-Key": adminKey,
                },
                body: JSON.stringify({
                    deadline: nextDeadline.toISOString(),
                }),
            });
            const payload = (await res.json().catch(() => null)) as
                | ApiEnvelope<unknown>
                | null;

            if (!res.ok || !payload?.success) {
                throw new Error(payload?.error || "更新截止时间失败");
            }

            toast.success("截止时间已更新");
            setIsEditingDeadline(false);
            await fetchActivityData();
        } catch (err) {
            toast.error(getErrorMessage(err));
        } finally {
            setIsSavingDeadline(false);
        }
    };

    const handleUpdateDescription = async () => {
        if (!activity) {
            return;
        }
        setIsUpdatingDescription(true);
        try {
            const res = await fetch(`/api/activities/${activity.id}`, {
                method: "PATCH",
                headers: {
                    "Content-Type": "application/json",
                    "X-Admin-Key": adminKey,
                },
                body: JSON.stringify({ description: editedDescription }),
            });
            const payload = (await res.json().catch(() => null)) as
                | ApiEnvelope<unknown>
                | null;

            if (!res.ok || !payload?.success) {
                throw new Error(payload?.error || "更新活动备注失败");
            }

            toast.success("活动备注已更新");
            setIsEditingDescription(false);
            await fetchActivityData();
        } catch (err) {
            toast.error(getErrorMessage(err));
        } finally {
            setIsUpdatingDescription(false);
        }
    };

    const handleLoadMatches = async () => {
        if (!activity) {
            return;
        }
        setIsLoadingMatches(true);
        try {
            const res = await fetch(
                `/api/activities/${activity.id}/matches`,
                {
                    headers: { "X-Admin-Key": adminKey },
                    cache: "no-store",
                }
            );
            const payload = (await res.json().catch(() => null)) as
                | ApiEnvelope<{ matches: MatchRow[] }>
                | null;

            if (!res.ok || !payload?.success || !payload.data) {
                throw new Error(payload?.error || "加载匹配结果失败");
            }

            setMatches(payload.data.matches);
            setIsSpoilerMode(true);
            setRevealedMatchId(null);
            toast.info("匹配结果已加载，默认模糊显示");
        } catch (err) {
            toast.error(getErrorMessage(err));
        } finally {
            setIsLoadingMatches(false);
        }
    };

    if (!keyReady) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-gray-900">
                <Loader2 className="h-8 w-8 animate-spin text-christmas-gold" />
            </div>
        );
    }

    if (!hasKey) {
        return (
            <main className="flex min-h-screen items-center justify-center bg-gray-900 p-6">
                <div className="glass-panel w-full max-w-md rounded-2xl p-8">
                    <div className="mb-6 text-center">
                        <ShieldAlert className="mx-auto mb-4 h-14 w-14 text-red-400" />
                        <h2 className="text-xl font-bold text-white">
                            需要管理员权限
                        </h2>
                        <p className="mt-2 text-sm text-white/50">
                            请输入 Admin Key 以管理此活动
                        </p>
                    </div>
                    <form onSubmit={handleVerifyKey} className="space-y-4">
                        <input
                            type="text"
                            value={keyInput}
                            onChange={(event) =>
                                setKeyInput(event.target.value)
                            }
                            placeholder="adm_..."
                            autoComplete="off"
                            autoCapitalize="off"
                            spellCheck={false}
                            autoFocus
                            className="w-full rounded-lg border border-white/10 bg-black/30 p-3 text-white outline-none focus:border-christmas-gold"
                        />
                        <button
                            type="submit"
                            disabled={isVerifyingKey}
                            className="flex w-full items-center justify-center gap-2 rounded-lg bg-christmas-gold py-3 font-bold text-christmas-red transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                            {isVerifyingKey ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                                <Key className="h-4 w-4" />
                            )}
                            进入管理后台
                        </button>
                        <Link
                            href="/host"
                            className="block text-center text-xs text-white/40 transition-colors hover:text-white/70"
                        >
                            返回房主入口
                        </Link>
                    </form>
                </div>
            </main>
        );
    }

    if (loading) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-gray-900">
                <Loader2 className="h-8 w-8 animate-spin text-christmas-gold" />
            </div>
        );
    }

    if (!activity) {
        return (
            <main className="flex min-h-screen items-center justify-center bg-gray-900 p-6">
                <div className="text-center">
                    <h2 className="mb-2 text-xl font-bold text-white">
                        无法加载活动后台
                    </h2>
                    <p className="mb-6 max-w-sm text-sm text-red-300">
                        {error || "活动不存在或 Admin Key 无效"}
                    </p>
                    <div className="flex justify-center gap-3">
                        <button
                            type="button"
                            onClick={() => {
                                setLoading(true);
                                void fetchActivityData();
                            }}
                            className="rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-sm text-white/70 transition-colors hover:bg-white/10"
                        >
                            重试
                        </button>
                        <button
                            type="button"
                            onClick={handleResetKey}
                            className="rounded-lg bg-christmas-gold px-4 py-2 text-sm font-bold text-christmas-red transition-colors hover:bg-yellow-500"
                        >
                            更换 Admin Key
                        </button>
                    </div>
                </div>
            </main>
        );
    }

    const isScrubbed = activity.scrubbedAt !== null;
    const isMatched = activity.status !== "OPEN";
    const canEditActivity = activity.status === "OPEN" && !isScrubbed;
    const sentCount = activity.progress.sentCount;
    const receivedCount = activity.progress.receivedCount;
    const total = activity.progress.total;
    const sentPercent = total > 0 ? (sentCount / total) * 100 : 0;
    const receivedPercent = total > 0 ? (receivedCount / total) * 100 : 0;
    const missingSent = Math.max(total - sentCount, 0);
    const missingReceived = Math.max(total - receivedCount, 0);

    const pendingType = pendingAction?.type ?? null;
    const pendingKickParticipant =
        pendingAction?.type === "kick" ? pendingAction.participant : null;
    const confirmLoading =
        pendingType === "match"
            ? isMatching
            : pendingType === "publish"
              ? isPublishing
              : pendingType === "scrub"
                ? isScrubbing
                : pendingType === "kick"
                  ? kickingId !== null
                  : false;

    const confirmTitle =
        pendingType === "match"
            ? "开始抽选？"
            : pendingType === "publish"
              ? "公开送礼人？"
              : pendingType === "scrub"
                ? "永久清除敏感信息？"
                : pendingKickParticipant
                  ? `移除 ${pendingKickParticipant.nickname}？`
                  : "";

    const confirmDescription =
        pendingType === "match" ? (
            <p>
                抽选后报名将立即截止，所有参与者会获得随机送礼对象，匹配结果不可修改。
            </p>
        ) : pendingType === "publish" ? (
            <div className="space-y-2">
                <p>
                    公开后所有参与者都能看到自己的 Secret Santa
                    是谁，此操作不可逆。
                </p>
                {!isScrubbed && (missingSent > 0 || missingReceived > 0) && (
                    <p className="rounded-lg border border-amber-400/20 bg-amber-500/10 px-3 py-2 text-amber-200/90">
                        当前尚有 {missingSent} 人未标记寄出、
                        {missingReceived} 人未标记收到。现在公开不会阻止后续打卡，确定要公开吗？
                    </p>
                )}
            </div>
        ) : pendingType === "scrub" ? (
            <div className="space-y-2">
                <p>
                    将物理清空所有参与者的姓名、手机号、收货地址与社交账号，仅保留昵称、愿望、祝福与打卡时间，永久无法恢复。
                </p>
                <p className="text-red-200/90">
                    清除后活动进入祝福纪念模式，抽选、修改截止时间、修改备注与移除参与者将全部冻结。
                </p>
            </div>
        ) : (
            <p>
                移除后对方将无法再通过原票根查看活动，服务端资料会被删除。
            </p>
        );

    return (
        <>
            <main className="flex min-h-screen justify-center bg-[#0F172A] p-0 font-sans sm:p-6">
                <div className="relative flex min-h-screen w-full max-w-lg flex-col overflow-hidden bg-[#0F172A] ring-1 ring-white/10 sm:min-h-[85vh] sm:rounded-2xl">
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
                                        setDeadlineInput(event.target.value)
                                    }
                                    className="rounded-lg border border-white/10 bg-black/30 px-2 py-1.5 text-xs text-white outline-none focus:border-christmas-gold"
                                />
                                <button
                                    type="button"
                                    onClick={handleSaveDeadline}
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
                                    onClick={() => setIsEditingDeadline(false)}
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
                                    {formatDateTime(
                                        new Date(activity.deadline)
                                    )}
                                </span>
                                {canEditActivity && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setDeadlineInput(
                                                toDatetimeLocal(activity.deadline)
                                            );
                                            setIsEditingDeadline(true);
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

                    <div className="border-b border-white/10 bg-[#1E293B]/30 px-4 py-3">
                        <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                                <div className="mb-1 flex items-center gap-2">
                                    <span className="text-xs uppercase tracking-wider text-white/60">
                                        活动备注
                                    </span>
                                    {canEditActivity && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                if (!isEditingDescription) {
                                                    setEditedDescription(
                                                        activity.description ??
                                                            ""
                                                    );
                                                    setIsEditingDescription(
                                                        true
                                                    );
                                                } else {
                                                    setIsEditingDescription(
                                                        false
                                                    );
                                                }
                                            }}
                                            title="编辑备注"
                                            aria-label="编辑备注"
                                            className="rounded p-1 text-white/40 transition-colors hover:bg-white/10 hover:text-white"
                                        >
                                            {isEditingDescription ? (
                                                <X className="h-3 w-3" />
                                            ) : (
                                                <Edit className="h-3 w-3" />
                                            )}
                                        </button>
                                    )}
                                </div>
                                {isEditingDescription && canEditActivity ? (
                                    <div className="space-y-2">
                                        <textarea
                                            value={editedDescription}
                                            onChange={(event) =>
                                                setEditedDescription(
                                                    event.target.value
                                                )
                                            }
                                            rows={3}
                                            placeholder="输入活动备注..."
                                            className="glass-input w-full resize-none rounded p-2 text-sm"
                                        />
                                        <div className="flex gap-2">
                                            <button
                                                type="button"
                                                onClick={
                                                    handleUpdateDescription
                                                }
                                                disabled={
                                                    isUpdatingDescription
                                                }
                                                className="inline-flex items-center gap-1 rounded bg-christmas-gold px-3 py-1 text-xs font-bold text-christmas-red disabled:opacity-60"
                                            >
                                                {isUpdatingDescription ? (
                                                    <Loader2 className="h-3 w-3 animate-spin" />
                                                ) : (
                                                    <Save className="h-3 w-3" />
                                                )}
                                                保存
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    setIsEditingDescription(
                                                        false
                                                    )
                                                }
                                                className="rounded bg-white/10 px-3 py-1 text-xs text-white"
                                            >
                                                取消
                                            </button>
                                        </div>
                                    </div>
                                ) : (
                                    <p className="whitespace-pre-wrap text-sm text-white/80">
                                        {activity.description || "暂无备注"}
                                    </p>
                                )}
                            </div>
                        </div>
                    </div>

                    {error && (
                        <div className="border-b border-red-500/20 bg-red-500/10 px-4 py-2 text-xs text-red-200">
                            {error}
                        </div>
                    )}

                    <div className="flex shrink-0 gap-2 p-4">
                        <button
                            type="button"
                            onClick={() => setActiveTab("participants")}
                            className={`flex-1 rounded-lg py-2 text-xs font-bold transition-colors ${
                                activeTab === "participants"
                                    ? "border border-white/20 bg-white/10 text-white"
                                    : "text-white/40 hover:text-white"
                            }`}
                        >
                            参与者 ({activity.participants.length})
                        </button>
                        <button
                            type="button"
                            onClick={() => setActiveTab("results")}
                            disabled={!isMatched}
                            className={`flex-1 rounded-lg py-2 text-xs font-bold transition-colors ${
                                activeTab === "results"
                                    ? "border border-white/20 bg-white/10 text-white"
                                    : "text-white/40 hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
                            }`}
                        >
                            结果
                        </button>
                    </div>

                    <div className="flex-1 space-y-3 px-4 pb-6">
                        {activeTab === "participants" && (
                            <>
                                {canEditActivity && (
                                    <div className="mb-4 rounded-xl border border-dashed border-white/20 bg-[#1E293B] p-4">
                                        <p className="text-[10px] uppercase tracking-wider text-white/40">
                                            公开邀请码
                                        </p>
                                        <div className="mt-1 flex items-center justify-between gap-2">
                                            <code className="block max-w-[220px] truncate font-mono text-xl font-bold tracking-widest text-white">
                                                {addKeyPrefix(
                                                    activity.id,
                                                    "invite"
                                                )}
                                            </code>
                                            <div className="flex shrink-0 items-center gap-1">
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        handleCopy(
                                                            addKeyPrefix(
                                                                activity.id,
                                                                "invite"
                                                            ),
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
                                                        handleCopy(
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
                                        <p className="text-xs text-white/30">
                                            等待玩家加入...
                                        </p>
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
                                                            {
                                                                participant.nickname
                                                            }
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
                                                            setExpandedParticipantId(
                                                                expandedParticipantId ===
                                                                    participant.id
                                                                    ? null
                                                                    : participant.id
                                                            )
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
                                                            onClick={() =>
                                                                setPendingAction({
                                                                    type: "kick",
                                                                    participant,
                                                                })
                                                            }
                                                            disabled={
                                                                kickingId !==
                                                                null
                                                            }
                                                            title="移除参与者"
                                                            aria-label={`移除 ${participant.nickname}`}
                                                            className="rounded-lg p-2 text-white/30 transition-colors hover:bg-red-500/10 hover:text-red-400 disabled:opacity-50"
                                                        >
                                                            {kickingId ===
                                                            participant.id ? (
                                                                <Loader2 className="h-4 w-4 animate-spin" />
                                                            ) : (
                                                                <Trash2 className="h-4 w-4" />
                                                            )}
                                                        </button>
                                                    )}
                                                </div>
                                            </div>

                                            {expandedParticipantId ===
                                                participant.id && (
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
                                                                handleCopy(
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
                        )}

                        {activeTab === "results" && (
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
                                            onClick={handleLoadMatches}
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
                                                onClick={() =>
                                                    setIsSpoilerMode(
                                                        (current) => !current
                                                    )
                                                }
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
                                                        revealedMatchId !==
                                                            match.participantId;
                                                    return (
                                                        <div
                                                            key={
                                                                match.participantId
                                                            }
                                                            className="flex items-center justify-between gap-2 rounded-xl border border-white/5 bg-[#1E293B] p-3"
                                                        >
                                                            <div className="flex min-w-0 flex-1 items-center gap-2">
                                                                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/10 text-[10px] text-white">
                                                                    {match.participantNickname.charAt(
                                                                        0
                                                                    )}
                                                                </span>
                                                                <span className="truncate text-sm font-medium text-white">
                                                                    {
                                                                        match.participantNickname
                                                                    }
                                                                </span>
                                                            </div>

                                                            <ArrowRight className="h-4 w-4 shrink-0 text-white/20" />

                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    setRevealedMatchId(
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
                                                                        blurred
                                                                            ? "blur-md"
                                                                            : ""
                                                                    }`}
                                                                >
                                                                    {
                                                                        match.targetNickname
                                                                    }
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
                        )}

                        {!isScrubbed && (
                            <div className="mt-6 rounded-xl border border-red-500/30 bg-red-500/5 p-4">
                                <div className="flex items-start gap-3">
                                    <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-300" />
                                    <div>
                                        <p className="text-sm font-medium text-red-200">
                                            清除敏感信息（结束活动）
                                        </p>
                                        <p className="mt-1 text-xs leading-relaxed text-white/50">
                                            将物理清空所有参与者的姓名、手机号、收货地址与社交账号，仅保留昵称、愿望、祝福与打卡时间。
                                        </p>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setPendingAction({
                                                    type: "scrub",
                                                })
                                            }
                                            className="mt-3 inline-flex items-center gap-2 rounded-lg border border-red-400/40 bg-red-500/10 px-3 py-2 text-xs font-medium text-red-200 transition-colors hover:bg-red-500/20"
                                        >
                                            <Lock className="h-3.5 w-3.5" />
                                            清除敏感信息
                                        </button>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>

                    <div className="sticky bottom-0 z-20 border-t border-white/10 bg-[#0F172A] p-4">
                        {activity.status === "OPEN" ? (
                            isScrubbed ? (
                                <p className="text-center text-xs text-amber-200/80">
                                    🔒 敏感信息已清除 · 活动已结束归档
                                </p>
                            ) : (
                                <button
                                    type="button"
                                    onClick={handleStartMatching}
                                    disabled={
                                        isMatching ||
                                        activity.participants.length < 2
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
                                onClick={() =>
                                    setPendingAction({ type: "publish" })
                                }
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
                                    所有参与者现在都可以看到他们的 Secret Santa
                                    是谁。
                                </p>
                            </div>
                        )}
                    </div>
                </div>
            </main>

            <ConfirmModal
                open={pendingAction !== null}
                title={confirmTitle}
                description={confirmDescription}
                confirmLabel={
                    pendingType === "match"
                        ? "确认抽选"
                        : pendingType === "publish"
                          ? "确认公开"
                          : pendingType === "scrub"
                            ? "永久清除"
                            : "确认移除"
                }
                cancelLabel="取消"
                variant={
                    pendingType === "scrub" || pendingType === "kick"
                        ? "danger"
                        : "gold"
                }
                loading={confirmLoading}
                requireConfirmText={
                    pendingType === "scrub" ? activity.name : undefined
                }
                confirmInputLabel={
                    pendingType === "scrub"
                        ? `请输入活动名称「${activity.name}」以确认`
                        : undefined
                }
                onCancel={() => {
                    if (!confirmLoading) {
                        setPendingAction(null);
                    }
                }}
                onConfirm={handleConfirmAction}
            />
        </>
    );
}
