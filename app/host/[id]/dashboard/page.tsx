"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { useToast } from "@/components/ui/toast";
import { copyToClipboard } from "@/lib/clipboard";
import {
    getHostSession,
    removeHostSession,
    saveHostSession,
} from "@/lib/local-vault";
import {
    ApiEnvelope,
    getErrorMessage,
    normalizeKey,
} from "@/lib/utils";
import { ActionBar } from "./_components/action-bar";
import { ActivityDescription } from "./_components/activity-description";
import { ActivityHeader } from "./_components/activity-header";
import { AdminKeyGate } from "./_components/admin-key-gate";
import { ParticipantsTab } from "./_components/participants-tab";
import { buildPendingActionConfig } from "./_components/pending-action-config";
import { ResultsTab } from "./_components/results-tab";
import { ScrubPanel } from "./_components/scrub-panel";
import type {
    Activity,
    MatchRow,
    Participant,
    PendingAction,
} from "./_components/types";

const KEY_ACTIVITY_MISMATCH_MESSAGE =
    "该 Admin Key 属于其他活动，请核对后重试";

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

    /**
     * 仅在活动数据就绪时执行处理函数，避免每个 handler 重复 if (!activity) return
     */
    const withActivity =
        <A extends unknown[]>(
            handler: (activity: Activity, ...args: A) => void | Promise<void>
        ) =>
        (...args: A): void => {
            if (!activity) {
                return;
            }

            void handler(activity, ...args);
        };

    const handleStartMatching = withActivity((activity) => {
        if (activity.participants.length < 2) {
            toast.info("至少需要 2 名参与者才能抽选");
            return;
        }
        setPendingAction({ type: "match" });
    });

    const runMatching = withActivity(async (activity) => {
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
    });

    const runPublish = withActivity(async (activity) => {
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
    });

    const runScrub = withActivity(async (activity) => {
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
    });

    const runKick = async (participant: Participant) => {
        setKickingId(participant.id);
        try {
            const res = await fetch(`/api/participants/${participant.id}`, {
                method: "DELETE",
                headers: { "X-Admin-Key": adminKey },
            });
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

    const handleSaveDeadline = withActivity(async (activity) => {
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
    });

    const handleUpdateDescription = withActivity(async (activity) => {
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
    });

    const handleToggleDescriptionEditing = withActivity((activity) => {
        if (!isEditingDescription) {
            setEditedDescription(activity.description ?? "");
            setIsEditingDescription(true);
        } else {
            setIsEditingDescription(false);
        }
    });

    const handleLoadMatches = withActivity(async (activity) => {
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
    });

    if (!keyReady) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-gray-900">
                <Loader2 className="h-8 w-8 animate-spin text-christmas-gold" />
            </div>
        );
    }

    if (!hasKey) {
        return (
            <AdminKeyGate
                keyInput={keyInput}
                isVerifyingKey={isVerifyingKey}
                onKeyInputChange={setKeyInput}
                onSubmit={handleVerifyKey}
            />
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

    const pendingConfig = buildPendingActionConfig({
        pendingAction,
        activity,
        isScrubbed,
        isMatching,
        isPublishing,
        isScrubbing,
        kickingId,
        onRunMatching: () => {
            void runMatching();
        },
        onRunPublish: () => {
            void runPublish();
        },
        onRunScrub: () => {
            void runScrub();
        },
        onRunKick: (participant) => {
            void runKick(participant);
        },
    });

    return (
        <>
            <main className="flex min-h-screen justify-center bg-[#0F172A] p-0 font-sans sm:p-6">
                <div className="relative flex min-h-screen w-full max-w-lg flex-col overflow-hidden bg-[#0F172A] ring-1 ring-white/10 sm:min-h-[85vh] sm:rounded-2xl">
                    <ActivityHeader
                        activity={activity}
                        isScrubbed={isScrubbed}
                        canEditActivity={canEditActivity}
                        isEditingDeadline={isEditingDeadline}
                        deadlineInput={deadlineInput}
                        isSavingDeadline={isSavingDeadline}
                        onDeadlineInputChange={setDeadlineInput}
                        onStartEditing={() => setIsEditingDeadline(true)}
                        onCancelEditing={() => setIsEditingDeadline(false)}
                        onSaveDeadline={handleSaveDeadline}
                    />

                    <ActivityDescription
                        activity={activity}
                        canEditActivity={canEditActivity}
                        isEditingDescription={isEditingDescription}
                        editedDescription={editedDescription}
                        isUpdatingDescription={isUpdatingDescription}
                        onToggleEditing={handleToggleDescriptionEditing}
                        onDescriptionChange={setEditedDescription}
                        onSave={handleUpdateDescription}
                        onCancel={() => setIsEditingDescription(false)}
                    />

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
                            <ParticipantsTab
                                activity={activity}
                                isScrubbed={isScrubbed}
                                isMatched={isMatched}
                                canEditActivity={canEditActivity}
                                expandedParticipantId={expandedParticipantId}
                                kickingId={kickingId}
                                onToggleParticipant={(participantId) =>
                                    setExpandedParticipantId((current) =>
                                        current === participantId
                                            ? null
                                            : participantId
                                    )
                                }
                                onKick={(participant) =>
                                    setPendingAction({
                                        type: "kick",
                                        participant,
                                    })
                                }
                                onCopy={handleCopy}
                            />
                        )}

                        {activeTab === "results" && (
                            <ResultsTab
                                matches={matches}
                                isSpoilerMode={isSpoilerMode}
                                revealedMatchId={revealedMatchId}
                                isLoadingMatches={isLoadingMatches}
                                onLoadMatches={handleLoadMatches}
                                onToggleSpoiler={() =>
                                    setIsSpoilerMode((current) => !current)
                                }
                                onRevealMatch={setRevealedMatchId}
                            />
                        )}

                        {!isScrubbed && (
                            <ScrubPanel
                                onScrub={() =>
                                    setPendingAction({ type: "scrub" })
                                }
                            />
                        )}
                    </div>

                    <ActionBar
                        activity={activity}
                        isScrubbed={isScrubbed}
                        isMatching={isMatching}
                        isPublishing={isPublishing}
                        onStartMatching={handleStartMatching}
                        onPublish={() => setPendingAction({ type: "publish" })}
                    />
                </div>
            </main>

            {pendingConfig && (
                <ConfirmModal
                    open
                    title={pendingConfig.title}
                    description={pendingConfig.description}
                    confirmLabel={pendingConfig.confirmLabel}
                    cancelLabel="取消"
                    variant={pendingConfig.variant}
                    loading={pendingConfig.loading}
                    requireConfirmText={pendingConfig.requireConfirmText}
                    confirmInputLabel={pendingConfig.confirmInputLabel}
                    onCancel={() => {
                        if (!pendingConfig.loading) {
                            setPendingAction(null);
                        }
                    }}
                    onConfirm={pendingConfig.onConfirm}
                />
            )}
        </>
    );
}
