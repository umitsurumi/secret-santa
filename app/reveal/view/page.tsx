"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
    ArrowLeft,
    Check,
    Copy,
    Edit2,
    Gift,
    Loader2,
    Lock,
    LogOut,
    MapPin,
    Phone,
    Quote,
    RefreshCw,
    Save,
    Send,
    UserRound,
} from "lucide-react";
import { ConfirmModal } from "@/components/ui/confirm-modal";
import { useToast } from "@/components/ui/toast";
import { copyToClipboard } from "@/lib/clipboard";
import {
    getActiveParticipantKey,
    removeParticipantSession,
    saveParticipantSession,
    setActiveParticipantKey,
} from "@/lib/local-vault";
import { formatDateTime, isActivityExpired } from "@/lib/utils";

type ActivityStatus = "OPEN" | "MATCHED" | "REVEALED";

interface RevealData {
    activity: {
        id: string;
        name: string;
        description: string | null;
        status: ActivityStatus;
        deadline: string;
        scrubbedAt: string | null;
    };
    participant: {
        id: string;
        nickname: string;
        socialAccount: string | null;
        realName: string | null;
        phone: string | null;
        address: string | null;
        noteToSanta: string;
        noteToTarget: string | null;
        sentAt: string | null;
        receivedAt: string | null;
    };
    target?: {
        nickname: string;
        socialAccount: string | null;
        noteToSanta: string;
        realName: string | null;
        phone: string | null;
        address: string | null;
    };
    incomingGift?: { sentAt: string | null };
    sender?: {
        nickname: string;
        socialAccount: string | null;
        noteToTarget: string | null;
    };
}

interface ApiEnvelope<T> {
    success?: boolean;
    error?: string;
    data?: T;
}

const LOCKED_TEXT = "🔒 敏感信息已清除";
const DEFAULT_SENDER_NOTE = "祝你拥有一个美好的圣诞节！";

const STATUS_LABELS: Record<ActivityStatus, string> = {
    OPEN: "报名中",
    MATCHED: "匹配已就绪",
    REVEALED: "送礼人已公开",
};

function getErrorMessage(error: unknown): string {
    return error instanceof Error ? error.message : "操作失败，请稍后重试";
}

interface ProfileFieldProps {
    label: string;
    value: string;
    onChange: (value: string) => void;
    required?: boolean;
    textarea?: boolean;
    placeholder?: string;
}

function ProfileField({
    label,
    value,
    onChange,
    required = false,
    textarea = false,
    placeholder,
}: ProfileFieldProps) {
    return (
        <label className="block">
            <span className="mb-1 block text-xs font-medium text-white/60">
                {label}
                <span className="ml-1 text-[10px] text-white/30">
                    {required ? "必填" : "选填"}
                </span>
            </span>
            {textarea ? (
                <textarea
                    value={value}
                    onChange={(event) => onChange(event.target.value)}
                    rows={3}
                    placeholder={placeholder}
                    className="glass-input w-full resize-none rounded-lg p-2.5 text-sm"
                />
            ) : (
                <input
                    value={value}
                    onChange={(event) => onChange(event.target.value)}
                    placeholder={placeholder}
                    className="glass-input w-full rounded-lg p-2.5 text-sm"
                />
            )}
        </label>
    );
}

export default function RevealViewPage() {
    const router = useRouter();
    const toast = useToast();

    const [keyReady, setKeyReady] = useState(false);
    const [participantKey, setParticipantKey] = useState("");
    const [data, setData] = useState<RevealData | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [isOpened, setIsOpened] = useState(false);

    const [isEditing, setIsEditing] = useState(false);
    const [editForm, setEditForm] = useState({
        nickname: "",
        socialAccount: "",
        realName: "",
        phone: "",
        address: "",
        noteToSanta: "",
        noteToTarget: "",
    });
    const [isSaving, setIsSaving] = useState(false);
    const [leaveOpen, setLeaveOpen] = useState(false);
    const [isLeaving, setIsLeaving] = useState(false);

    const [noteDraft, setNoteDraft] = useState("");
    const [isSavingNote, setIsSavingNote] = useState(false);
    const [checkinBusy, setCheckinBusy] = useState<"sent" | "received" | null>(
        null
    );

    const fetchReveal = useCallback(async (key: string) => {
        try {
            const res = await fetch("/api/reveal", {
                headers: { "X-Participant-Key": key },
                cache: "no-store",
            });
            const payload = (await res.json().catch(() => null)) as
                | ApiEnvelope<RevealData>
                | null;

            if (!res.ok || !payload?.success || !payload.data) {
                throw new Error(payload?.error || "无法加载你的活动信息");
            }

            const next = payload.data;
            setData(next);
            setError("");
            setNoteDraft(next.participant.noteToTarget ?? "");
            saveParticipantSession({
                participantKey: key,
                nickname: next.participant.nickname,
                activityId: next.activity.id,
                activityName: next.activity.name,
            });
        } catch (err) {
            setError(getErrorMessage(err));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        const activeKey = getActiveParticipantKey();
        if (!activeKey) {
            setKeyReady(true);
            setLoading(false);
            return;
        }
        setParticipantKey(activeKey);
        setKeyReady(true);
    }, []);

    useEffect(() => {
        if (participantKey) {
            void fetchReveal(participantKey);
        }
    }, [participantKey, fetchReveal]);

    const startEditing = () => {
        if (!data) {
            return;
        }
        const { participant } = data;
        setEditForm({
            nickname: participant.nickname ?? "",
            socialAccount: participant.socialAccount ?? "",
            realName: participant.realName ?? "",
            phone: participant.phone ?? "",
            address: participant.address ?? "",
            noteToSanta: participant.noteToSanta ?? "",
            noteToTarget: participant.noteToTarget ?? "",
        });
        setIsEditing(true);
    };

    const handleSaveProfile = async () => {
        if (!data || !participantKey) {
            return;
        }

        const requiredValues = [
            editForm.nickname,
            editForm.realName,
            editForm.phone,
            editForm.address,
            editForm.noteToSanta,
        ];

        if (requiredValues.some((value) => !value.trim())) {
            toast.error("请填写所有必填字段");
            return;
        }

        setIsSaving(true);
        try {
            const res = await fetch(`/api/participants/${data.participant.id}`, {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json",
                    "X-Participant-Key": participantKey,
                },
                body: JSON.stringify({
                    nickname: editForm.nickname.trim(),
                    socialAccount: editForm.socialAccount.trim(),
                    realName: editForm.realName.trim(),
                    phone: editForm.phone.trim(),
                    address: editForm.address.trim(),
                    noteToSanta: editForm.noteToSanta.trim(),
                    noteToTarget: editForm.noteToTarget.trim(),
                }),
            });
            const payload = (await res.json().catch(() => null)) as
                | ApiEnvelope<unknown>
                | null;

            if (!res.ok || !payload?.success) {
                throw new Error(payload?.error || "保存资料失败");
            }

            toast.success("资料已更新");
            setIsEditing(false);
            await fetchReveal(participantKey);
        } catch (err) {
            toast.error(getErrorMessage(err));
        } finally {
            setIsSaving(false);
        }
    };

    const handleLeave = async () => {
        if (!data || !participantKey) {
            return;
        }

        setIsLeaving(true);
        try {
            const res = await fetch(`/api/participants/${data.participant.id}`, {
                method: "DELETE",
                headers: { "X-Participant-Key": participantKey },
            });
            const payload = (await res.json().catch(() => null)) as
                | ApiEnvelope<unknown>
                | null;

            if (!res.ok || !payload?.success) {
                throw new Error(payload?.error || "退出活动失败");
            }

            removeParticipantSession(participantKey);
            setActiveParticipantKey(null);
            toast.success("已退出活动");
            router.push("/");
        } catch (err) {
            toast.error(getErrorMessage(err));
            setIsLeaving(false);
        }
    };

    const handleSaveNote = async () => {
        if (!participantKey) {
            return;
        }

        setIsSavingNote(true);
        try {
            const res = await fetch("/api/reveal/note", {
                method: "PATCH",
                headers: {
                    "Content-Type": "application/json",
                    "X-Participant-Key": participantKey,
                },
                body: JSON.stringify({ noteToTarget: noteDraft }),
            });
            const payload = (await res.json().catch(() => null)) as
                | ApiEnvelope<{ noteToTarget: string | null }>
                | null;

            if (!res.ok || !payload?.success || !payload.data) {
                throw new Error(payload?.error || "保存祝福失败");
            }

            setData((current) =>
                current
                    ? {
                          ...current,
                          participant: {
                              ...current.participant,
                              noteToTarget: payload.data!.noteToTarget,
                          },
                      }
                    : current
            );
            setNoteDraft(payload.data.noteToTarget ?? "");
            toast.success("祝福已保存");
        } catch (err) {
            toast.error(getErrorMessage(err));
        } finally {
            setIsSavingNote(false);
        }
    };

    const handleCheckin = async (type: "sent" | "received") => {
        if (!data || !participantKey) {
            return;
        }

        const checked =
            type === "sent"
                ? !data.participant.sentAt
                : !data.participant.receivedAt;

        setCheckinBusy(type);
        try {
            const res = await fetch("/api/reveal/checkin", {
                method: "PATCH",
                headers: {
                    "Content-Type": "application/json",
                    "X-Participant-Key": participantKey,
                },
                body: JSON.stringify({ type, checked }),
            });
            const payload = (await res.json().catch(() => null)) as
                | ApiEnvelope<{
                      sentAt: string | null;
                      receivedAt: string | null;
                  }>
                | null;

            if (!res.ok || !payload?.success || !payload.data) {
                throw new Error(payload?.error || "更新打卡状态失败");
            }

            setData((current) =>
                current
                    ? {
                          ...current,
                          participant: {
                              ...current.participant,
                              sentAt: payload.data!.sentAt,
                              receivedAt: payload.data!.receivedAt,
                          },
                      }
                    : current
            );
            toast.success(
                checked
                    ? type === "sent"
                        ? "已标记为已寄出"
                        : "已标记为已收到"
                    : "已撤销打卡"
            );
        } catch (err) {
            toast.error(getErrorMessage(err));
        } finally {
            setCheckinBusy(null);
        }
    };

    const handleCopyAddress = async () => {
        const target = data?.target;
        if (!target) {
            return;
        }

        const text = [
            `收件人：${target.realName ?? ""}`,
            `手机：${target.phone ?? ""}`,
            `地址：${target.address ?? ""}`,
        ].join("\n");
        const copied = await copyToClipboard(text);
        if (copied) {
            toast.success("完整收货信息已复制");
        } else {
            toast.error("复制失败，请手动选择文本复制");
        }
    };

    if (!keyReady) {
        return (
            <main className="flex min-h-screen items-center justify-center bg-festive-gradient">
                <Loader2 className="h-10 w-10 animate-spin text-christmas-gold" />
            </main>
        );
    }

    if (!participantKey) {
        return (
            <main className="flex min-h-screen items-center justify-center bg-festive-gradient p-6">
                <div className="glass-panel w-full max-w-md rounded-2xl p-8 text-center">
                    <Lock className="mx-auto mb-4 h-12 w-12 text-christmas-gold" />
                    <h1 className="font-serif text-2xl font-bold text-white">
                        未找到本机票根
                    </h1>
                    <p className="mt-2 text-sm text-white/60">
                        请先输入参与者密钥，或使用旧链接重新打开一次。
                    </p>
                    <div className="mt-6 flex flex-col gap-3">
                        <Link
                            href="/reveal"
                            className="rounded-xl bg-christmas-gold py-3 text-sm font-bold text-christmas-red transition-colors hover:bg-yellow-500"
                        >
                            前往输入密钥
                        </Link>
                        <Link
                            href="/"
                            className="rounded-xl border border-white/10 bg-white/5 py-3 text-sm text-white/70 transition-colors hover:bg-white/10"
                        >
                            返回首页
                        </Link>
                    </div>
                </div>
            </main>
        );
    }

    if (loading) {
        return (
            <main className="flex min-h-screen items-center justify-center bg-festive-gradient">
                <Loader2 className="h-10 w-10 animate-spin text-christmas-gold" />
            </main>
        );
    }

    if (error || !data) {
        return (
            <main className="flex min-h-screen flex-col items-center justify-center bg-festive-gradient p-6 text-center">
                <p className="mb-2 text-lg text-red-300">无法加载活动信息</p>
                <p className="mb-6 max-w-sm text-sm text-white/60">
                    {error || "票根可能已失效，请重新输入参与者密钥。"}
                </p>
                <div className="flex gap-3">
                    <button
                        type="button"
                        onClick={() => {
                            setLoading(true);
                            void fetchReveal(participantKey);
                        }}
                        className="rounded-xl border border-white/10 bg-white/5 px-5 py-2.5 text-sm text-white/80 transition-colors hover:bg-white/10"
                    >
                        重试
                    </button>
                    <Link
                        href="/reveal"
                        className="rounded-xl bg-christmas-gold px-5 py-2.5 text-sm font-bold text-christmas-red transition-colors hover:bg-yellow-500"
                    >
                        返回登录
                    </Link>
                </div>
            </main>
        );
    }

    const { activity, participant, target } = data;
    const scrubbed = activity.scrubbedAt !== null;
    const status = activity.status;
    const canEditNote = status === "MATCHED" && !scrubbed;
    const canCheckin = !scrubbed && status !== "OPEN";
    const deadlineDate = new Date(activity.deadline);

    const topBar = (
        <div className="mb-6 flex items-center justify-between">
            <Link
                href="/"
                className="glass-panel flex items-center gap-2 rounded-full px-4 py-2 text-sm text-white/80 transition-colors hover:bg-white/10"
            >
                <ArrowLeft className="h-4 w-4" />
                返回首页
            </Link>
            <Link
                href="/reveal"
                className="text-xs text-white/50 underline-offset-4 transition-colors hover:text-white hover:underline"
            >
                切换票根
            </Link>
        </div>
    );

    if (status === "OPEN") {
        if (isEditing && !scrubbed) {
            return (
                <main className="min-h-screen bg-festive-gradient p-6">
                    <div className="mx-auto w-full max-w-md">
                        {topBar}
                        <div className="glass-panel rounded-2xl p-6">
                            <div className="mb-6 flex items-center justify-between">
                                <h1 className="font-serif text-2xl font-bold text-white">
                                    修改我的资料
                                </h1>
                                <button
                                    type="button"
                                    onClick={() => setIsEditing(false)}
                                    className="rounded-lg p-1.5 text-white/50 transition-colors hover:bg-white/10 hover:text-white"
                                    aria-label="关闭编辑"
                                >
                                    ✕
                                </button>
                            </div>

                            <div className="space-y-4">
                                <ProfileField
                                    label="昵称"
                                    value={editForm.nickname}
                                    onChange={(nickname) =>
                                        setEditForm((current) => ({
                                            ...current,
                                            nickname,
                                        }))
                                    }
                                    required
                                />
                                <ProfileField
                                    label="社交账号"
                                    value={editForm.socialAccount}
                                    onChange={(socialAccount) =>
                                        setEditForm((current) => ({
                                            ...current,
                                            socialAccount,
                                        }))
                                    }
                                    placeholder="微信号 / 手机号，方便对方联系你"
                                />
                                <ProfileField
                                    label="收件人姓名"
                                    value={editForm.realName}
                                    onChange={(realName) =>
                                        setEditForm((current) => ({
                                            ...current,
                                            realName,
                                        }))
                                    }
                                    required
                                />
                                <ProfileField
                                    label="手机号"
                                    value={editForm.phone}
                                    onChange={(phone) =>
                                        setEditForm((current) => ({
                                            ...current,
                                            phone,
                                        }))
                                    }
                                    required
                                />
                                <ProfileField
                                    label="收货地址"
                                    value={editForm.address}
                                    onChange={(address) =>
                                        setEditForm((current) => ({
                                            ...current,
                                            address,
                                        }))
                                    }
                                    required
                                    textarea
                                />
                                <ProfileField
                                    label="给送礼人的愿望清单"
                                    value={editForm.noteToSanta}
                                    onChange={(noteToSanta) =>
                                        setEditForm((current) => ({
                                            ...current,
                                            noteToSanta,
                                        }))
                                    }
                                    required
                                    textarea
                                />
                                <ProfileField
                                    label="给收礼人的祝福语"
                                    value={editForm.noteToTarget}
                                    onChange={(noteToTarget) =>
                                        setEditForm((current) => ({
                                            ...current,
                                            noteToTarget,
                                        }))
                                    }
                                    placeholder="可先留空，抽选知道送给谁后再写"
                                    textarea
                                />
                            </div>

                            <button
                                type="button"
                                onClick={handleSaveProfile}
                                disabled={isSaving}
                                className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-christmas-gold py-3 font-bold text-christmas-red transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                                {isSaving ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                    <Save className="h-4 w-4" />
                                )}
                                保存资料
                            </button>
                        </div>
                    </div>
                </main>
            );
        }

        return (
            <main className="min-h-screen bg-festive-gradient p-6">
                <div className="mx-auto w-full max-w-md">
                    {topBar}

                    {scrubbed && (
                        <div className="mb-4 rounded-2xl border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-100">
                            🔒 本活动敏感信息已安全清除，当前为祝福纪念模式
                        </div>
                    )}

                    <div className="glass-panel rounded-2xl p-8 text-center">
                        <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-white/10">
                            <span className="text-4xl">
                                {scrubbed ? "🔒" : "⏳"}
                            </span>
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
                                    onClick={startEditing}
                                    className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-white/10 py-2.5 text-sm font-medium text-white transition-colors hover:bg-white/20"
                                >
                                    <Edit2 className="h-4 w-4" />
                                    修改信息
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setLeaveOpen(true)}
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
                        onCancel={() => {
                            if (!isLeaving) {
                                setLeaveOpen(false);
                            }
                        }}
                        onConfirm={handleLeave}
                    />
                </div>
            </main>
        );
    }

    if (!isOpened) {
        return (
            <main className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-festive-gradient p-6">
                <div className="pointer-events-none absolute inset-0 opacity-40">
                    <div className="absolute -left-16 top-10 h-64 w-64 rounded-full bg-christmas-gold/20 blur-3xl" />
                    <div className="absolute -right-10 bottom-0 h-64 w-64 rounded-full bg-emerald-500/20 blur-3xl" />
                </div>

                <div className="relative z-10 w-full max-w-md">
                    {topBar}

                    {scrubbed && (
                        <div className="mb-4 rounded-2xl border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-center text-sm text-amber-100">
                            🔒 敏感信息已清除，当前为祝福纪念模式
                        </div>
                    )}

                    <div className="flex flex-col items-center text-center">
                        <p className="mb-1 text-xs uppercase tracking-[0.3em] text-white/40">
                            {activity.name}
                        </p>
                        <h1 className="font-serif text-3xl font-bold text-white drop-shadow-lg">
                            匹配已就绪
                        </h1>
                        <p className="mt-2 text-sm italic text-white/60">
                            你的送礼对象已选定。
                        </p>

                        <button
                            type="button"
                            onClick={() => setIsOpened(true)}
                            className="group relative mt-10 w-full max-w-[320px] cursor-pointer"
                            aria-label="打开信封查看匹配结果"
                        >
                            <div className="relative flex aspect-4/3 items-center justify-center overflow-hidden rounded-xl border border-white/20 bg-linear-to-br from-[#f7e7c1] via-[#f4e4bc] to-[#e8d3a1] shadow-2xl transition-transform duration-500 group-hover:-translate-y-2 group-hover:scale-[1.03]">
                                <div
                                    className="absolute inset-0 opacity-40"
                                    style={{
                                        backgroundImage:
                                            "repeating-linear-gradient(45deg, rgba(142,0,28,0.06) 0 2px, transparent 2px 7px)",
                                    }}
                                />
                                <div
                                    className="absolute left-0 top-0 z-10 h-1/2 w-full bg-black/5"
                                    style={{
                                        clipPath:
                                            "polygon(0 0, 100% 0, 50% 100%)",
                                    }}
                                />
                                <div className="relative z-20 flex h-16 w-16 items-center justify-center rounded-full border-4 border-[#8E001C]/20 bg-linear-to-br from-[#ff4d4d] to-[#8E001C] shadow-lg transition-all group-hover:shadow-[0_0_20px_rgba(212,175,55,0.5)]">
                                    <span className="font-serif text-xl font-bold text-white/90 drop-shadow-md">
                                        S
                                    </span>
                                </div>
                                <span className="absolute bottom-6 font-serif text-sm font-bold uppercase tracking-widest text-[#8E001C]/60">
                                    点击打开
                                </span>
                            </div>
                        </button>

                        <div className="mt-10 space-y-2">
                            <p className="text-xs uppercase tracking-wider text-white/30">
                                活动状态：{STATUS_LABELS[status]}
                            </p>
                            <div className="mx-auto h-8 w-px bg-linear-to-b from-white/20 to-transparent" />
                        </div>
                    </div>
                </div>
            </main>
        );
    }

    const sentAt = participant.sentAt;
    const receivedAt = participant.receivedAt;
    const incomingSentAt = data.incomingGift?.sentAt ?? null;

    const receivingFields = [
        {
            label: "收件人",
            value: target?.realName ?? null,
            icon: UserRound,
        },
        { label: "手机", value: target?.phone ?? null, icon: Phone },
        { label: "地址", value: target?.address ?? null, icon: MapPin },
    ];

    return (
        <main className="min-h-screen bg-[#0F172A] px-0 py-0 md:px-6 md:py-8">
            <div className="mx-auto w-full max-w-5xl">
                <div className="px-6 pt-6 md:px-0 md:pt-0">{topBar}</div>

                {scrubbed && (
                    <div className="mx-6 mb-4 rounded-2xl border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-100 md:mx-0">
                        🔒 本活动敏感信息已安全清除，当前为祝福纪念模式
                    </div>
                )}

                <div className="overflow-hidden rounded-none border border-white/10 bg-[#1C1C1E] shadow-2xl md:rounded-3xl">
                    <div className="relative h-40 w-full shrink-0 bg-[#8E001C] md:h-52">
                        <div className="absolute inset-0 overflow-hidden">
                            <div className="absolute -right-10 -top-10 h-64 w-64 rounded-full bg-white/10 blur-3xl" />
                            <div className="absolute bottom-0 left-0 h-64 w-64 rounded-full bg-black/20 blur-3xl" />
                        </div>
                        <div className="absolute -bottom-10 left-6 z-20 md:left-10">
                            <div className="flex h-24 w-24 items-center justify-center rounded-2xl border-4 border-[#1C1C1E] bg-linear-to-br from-[#D4AF37] to-yellow-600 shadow-xl md:h-32 md:w-32">
                                <span className="select-none text-4xl md:text-5xl">
                                    🎁
                                </span>
                            </div>
                        </div>
                        <div className="absolute right-6 top-6 z-20 text-right md:right-10 md:top-8">
                            <p className="text-xs uppercase tracking-widest text-white/50">
                                {STATUS_LABELS[status]}
                            </p>
                            <p className="font-serif text-lg font-bold text-white">
                                {activity.name}
                            </p>
                            {activity.description && (
                                <p className="mt-1 max-w-[220px] whitespace-pre-wrap text-xs text-white/60">
                                    {activity.description}
                                </p>
                            )}
                        </div>
                    </div>

                    <div className="grid gap-8 p-6 pt-16 md:p-10 md:pt-10 lg:grid-cols-2">
                        <section className="space-y-6">
                            <div className="md:pl-44">
                                <p className="mb-2 text-xs uppercase tracking-wider text-white/40">
                                    你是以下参与者的圣诞老人
                                </p>
                                <h2 className="font-serif text-3xl font-bold text-white md:text-4xl">
                                    {target?.nickname ?? "神秘参与者"}
                                </h2>
                                {scrubbed ? (
                                    <p className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-500/10 px-3 py-1 text-xs text-amber-200">
                                        {LOCKED_TEXT}
                                    </p>
                                ) : (
                                    target?.socialAccount && (
                                        <p className="mt-2 flex items-center gap-2 text-sm text-white/50">
                                            <span className="h-1.5 w-1.5 rounded-full bg-green-500/50" />
                                            {target.socialAccount}
                                        </p>
                                    )
                                )}
                            </div>

                            <div className="rounded-2xl border border-white/5 bg-[#2C2C2E] p-6 shadow-lg">
                                <div className="mb-4 flex items-center gap-2">
                                    <div className="rounded-lg bg-[#D4AF37]/10 p-1.5">
                                        <Gift className="h-4 w-4 text-[#D4AF37]" />
                                    </div>
                                    <span className="text-sm font-medium tracking-wide text-white/80">
                                        TA 的愿望
                                    </span>
                                </div>
                                <p className="whitespace-pre-wrap text-base font-light leading-relaxed text-white/90">
                                    {target?.noteToSanta ||
                                        "TA 没有留下特别的愿望，自由发挥吧！"}
                                </p>
                            </div>

                            <div className="rounded-2xl border border-white/5 bg-[#2C2C2E] p-6 shadow-lg">
                                <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                    <p className="text-sm font-medium text-white/80">
                                        收件信息
                                    </p>
                                    {!scrubbed && (
                                        <button
                                            type="button"
                                            onClick={handleCopyAddress}
                                            className="inline-flex items-center justify-center gap-2 rounded-lg border border-christmas-gold/30 bg-christmas-gold/10 px-3 py-2 text-xs font-medium text-christmas-gold transition-colors hover:bg-christmas-gold/20"
                                        >
                                            <Copy className="h-3.5 w-3.5" />
                                            一键复制完整收货信息
                                        </button>
                                    )}
                                </div>

                                <div className="space-y-4">
                                    {receivingFields.map((field) => {
                                        const Icon = field.icon;
                                        return (
                                            <div
                                                key={field.label}
                                                className="flex items-start gap-3"
                                            >
                                                <div className="mt-0.5 shrink-0 rounded-xl bg-white/5 p-2.5">
                                                    <Icon className="h-4 w-4 text-white/50" />
                                                </div>
                                                <div className="min-w-0">
                                                    <p className="mb-0.5 text-[10px] uppercase tracking-wider text-white/40">
                                                        {field.label}
                                                    </p>
                                                    <p className="select-text break-words text-sm leading-relaxed text-white/80 md:text-base">
                                                        {scrubbed
                                                            ? LOCKED_TEXT
                                                            : field.value ||
                                                              "对方未填写"}
                                                    </p>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>

                            <div className="rounded-2xl border border-white/5 bg-[#2C2C2E] p-5">
                                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                                    <div>
                                        <p className="text-sm font-medium text-white/80">
                                            我的寄出状态
                                        </p>
                                        <p className="mt-1 text-xs text-white/45">
                                            {sentAt
                                                ? `已寄出 · ${formatDateTime(
                                                      new Date(sentAt)
                                                  )}`
                                                : "还未标记寄出"}
                                        </p>
                                    </div>
                                    {canCheckin ? (
                                        <button
                                            type="button"
                                            onClick={() =>
                                                handleCheckin("sent")
                                            }
                                            disabled={checkinBusy !== null}
                                            className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                                                sentAt
                                                    ? "border border-emerald-400/30 bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/20"
                                                    : "bg-christmas-gold text-christmas-red hover:bg-yellow-500"
                                            }`}
                                        >
                                            {checkinBusy === "sent" ? (
                                                <Loader2 className="h-4 w-4 animate-spin" />
                                            ) : sentAt ? (
                                                <Check className="h-4 w-4" />
                                            ) : (
                                                <Send className="h-4 w-4" />
                                            )}
                                            {sentAt
                                                ? "已寄出（点击撤销）"
                                                : "我已寄出礼物"}
                                        </button>
                                    ) : (
                                        <span className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-white/60">
                                            {sentAt ? "已寄出 🎁" : "准备中"}
                                        </span>
                                    )}
                                </div>
                            </div>

                            <div className="rounded-2xl border border-white/5 bg-[#2C2C2E] p-5">
                                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                                    <div>
                                        <p className="text-sm font-medium text-white/80">
                                            来自神秘圣诞老人的礼物状态
                                        </p>
                                        <p className="mt-1 text-xs text-white/45">
                                            不会透露送礼人身份
                                        </p>
                                        {receivedAt && (
                                            <p className="mt-1 text-xs text-emerald-300/80">
                                                你已于{" "}
                                                {formatDateTime(
                                                    new Date(receivedAt)
                                                )}{" "}
                                                标记收到
                                            </p>
                                        )}
                                    </div>
                                    <div className="flex flex-col gap-2 sm:items-end">
                                        <span
                                            className={`inline-flex items-center justify-center gap-2 rounded-full border px-3 py-1 text-xs ${
                                                incomingSentAt
                                                    ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-200"
                                                    : "border-white/10 bg-white/5 text-white/50"
                                            }`}
                                        >
                                            {incomingSentAt
                                                ? "已寄出 🎁"
                                                : "准备中"}
                                        </span>
                                        {canCheckin ? (
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    handleCheckin("received")
                                                }
                                                disabled={
                                                    checkinBusy !== null
                                                }
                                                className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                                                    receivedAt
                                                        ? "border border-emerald-400/30 bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/20"
                                                        : "bg-white/10 text-white hover:bg-white/20"
                                                }`}
                                            >
                                                {checkinBusy ===
                                                "received" ? (
                                                    <Loader2 className="h-4 w-4 animate-spin" />
                                                ) : receivedAt ? (
                                                    <Check className="h-4 w-4" />
                                                ) : (
                                                    <Gift className="h-4 w-4" />
                                                )}
                                                {receivedAt
                                                    ? "已收到（点击撤销）"
                                                    : "我已收到礼物"}
                                            </button>
                                        ) : (
                                            <span className="text-xs text-white/50">
                                                {receivedAt
                                                    ? "已收到 ✅"
                                                    : "未收到"}
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </div>

                            <div className="rounded-2xl border border-white/5 bg-[#2C2C2E] p-5">
                                <div className="mb-3 flex items-center gap-2">
                                    <Quote className="h-4 w-4 text-christmas-gold" />
                                    <p className="text-sm font-medium text-white/80">
                                        写给 TA 的圣诞祝福
                                    </p>
                                    {!canEditNote && (
                                        <span className="ml-auto text-[10px] uppercase tracking-wider text-white/30">
                                            只读
                                        </span>
                                    )}
                                </div>

                                {canEditNote ? (
                                    <>
                                        <textarea
                                            value={noteDraft}
                                            onChange={(event) =>
                                                setNoteDraft(event.target.value)
                                            }
                                            rows={4}
                                            maxLength={1000}
                                            placeholder="写下你想对收礼人说的圣诞祝福…"
                                            className="glass-input w-full resize-none rounded-xl p-3 text-sm"
                                        />
                                        <div className="mt-2 flex items-center justify-between">
                                            <span className="text-[10px] text-white/30">
                                                {noteDraft.length}/1000
                                            </span>
                                            <button
                                                type="button"
                                                onClick={handleSaveNote}
                                                disabled={isSavingNote}
                                                className="inline-flex items-center gap-2 rounded-lg bg-christmas-gold px-4 py-2 text-xs font-bold text-christmas-red transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-60"
                                            >
                                                {isSavingNote ? (
                                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                                ) : (
                                                    <Save className="h-3.5 w-3.5" />
                                                )}
                                                保存祝福
                                            </button>
                                        </div>
                                    </>
                                ) : (
                                    <p className="whitespace-pre-wrap text-sm leading-relaxed text-white/75">
                                        {participant.noteToTarget ||
                                            "你还没有留下祝福。"}
                                    </p>
                                )}
                                {!canEditNote && !scrubbed && (
                                    <p className="mt-3 text-[11px] text-white/30">
                                        送礼人已公开，祝福内容已锁定。
                                    </p>
                                )}
                            </div>
                        </section>

                        {status === "REVEALED" && data.sender && (
                            <aside className="relative h-fit rounded-2xl bg-[#f1f5f9] p-6 text-slate-800 shadow-xl md:p-8">
                                <div className="absolute -top-3 left-1/2 flex h-8 w-32 -translate-x-1/2 rotate-1 items-center justify-center bg-red-600/90 shadow-sm">
                                    <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-white">
                                        Merry Christmas
                                    </span>
                                </div>

                                <div className="mt-4 flex flex-col items-center gap-4 text-center">
                                    <span className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-amber-700">
                                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-500" />
                                        Secret Santa Revealed
                                    </span>
                                    <div className="flex h-20 w-20 items-center justify-center rounded-full border-4 border-slate-100 bg-white text-4xl shadow-inner">
                                        🎅
                                    </div>
                                    <div>
                                        <h2 className="font-serif text-2xl font-bold text-slate-900">
                                            来自你的圣诞老人
                                        </h2>
                                        <p className="mt-2 text-lg font-semibold text-slate-800">
                                            {data.sender.nickname}
                                        </p>
                                        {scrubbed ? (
                                            <p className="mt-1 text-sm text-amber-700">
                                                {LOCKED_TEXT}
                                            </p>
                                        ) : (
                                            data.sender.socialAccount && (
                                                <p className="mt-1 text-sm text-slate-500">
                                                    {data.sender.socialAccount}
                                                </p>
                                            )
                                        )}
                                    </div>
                                </div>

                                <div className="relative mt-8">
                                    <Quote className="absolute -left-2 -top-4 h-8 w-8 text-slate-200" />
                                    <div className="relative z-10 rounded-xl border border-slate-200/60 bg-white/70 p-6 backdrop-blur-sm">
                                        <p className="whitespace-pre-wrap font-serif text-base italic leading-relaxed text-slate-700">
                                            {data.sender.noteToTarget ||
                                                DEFAULT_SENDER_NOTE}
                                        </p>
                                    </div>
                                </div>

                                <p className="mt-6 text-center text-[11px] text-slate-400">
                                    这份祝福会一直保留作纪念
                                </p>
                            </aside>
                        )}
                    </div>

                    <div className="px-6 pb-10 text-center md:px-10">
                        <p className="text-xs uppercase tracking-widest text-white/20">
                            Made with ❤️ for Secret Santa
                        </p>
                    </div>
                </div>
            </div>

            <button
                type="button"
                onClick={() => {
                    setLoading(true);
                    void fetchReveal(participantKey);
                }}
                className="fixed bottom-4 right-4 z-30 inline-flex items-center gap-2 rounded-full border border-white/10 bg-[#1C1C1E]/90 px-4 py-2 text-xs text-white/60 shadow-lg backdrop-blur transition-colors hover:text-white"
            >
                <RefreshCw className="h-3.5 w-3.5" />
                刷新状态
            </button>
        </main>
    );
}
