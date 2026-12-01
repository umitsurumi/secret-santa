"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, Lock } from "lucide-react";
import { useToast } from "@/components/ui/toast";
import { copyToClipboard } from "@/lib/clipboard";
import {
    getActiveParticipantKey,
    removeParticipantSession,
    saveParticipantSession,
    setActiveParticipantKey,
} from "@/lib/local-vault";
import { parseProfile } from "@/lib/participant-profile";
import { ApiEnvelope, getErrorMessage } from "@/lib/utils";
import { EnvelopeView } from "./_components/envelope-view";
import { GiftView } from "./_components/gift-view";
import { OpenWaitView } from "./_components/open-wait-view";
import { ProfileEditView } from "./_components/profile-edit-view";
import type {
    CheckinType,
    ProfileFormState,
    RevealData,
} from "./_components/types";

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
    const [editForm, setEditForm] = useState<ProfileFormState>({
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
    const [checkinBusy, setCheckinBusy] = useState<CheckinType | null>(null);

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

    const handleEditFormChange = (
        field: keyof ProfileFormState,
        value: string
    ) => {
        setEditForm((current) => ({
            ...current,
            [field]: value,
        }));
    };

    const handleSaveProfile = async () => {
        if (!data || !participantKey) {
            return;
        }

        const parsed = parseProfile(editForm);

        if ("error" in parsed) {
            toast.error(parsed.error);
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
                body: JSON.stringify(parsed.data),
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

    const handleCheckin = async (type: CheckinType) => {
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

    const { activity } = data;
    const scrubbed = activity.scrubbedAt !== null;
    const status = activity.status;

    if (status === "OPEN") {
        if (isEditing && !scrubbed) {
            return (
                <ProfileEditView
                    form={editForm}
                    isSaving={isSaving}
                    onChange={handleEditFormChange}
                    onSave={handleSaveProfile}
                    onClose={() => setIsEditing(false)}
                />
            );
        }

        return (
            <OpenWaitView
                activity={activity}
                participant={data.participant}
                scrubbed={scrubbed}
                leaveOpen={leaveOpen}
                isLeaving={isLeaving}
                onStartEditing={startEditing}
                onLeaveOpen={() => setLeaveOpen(true)}
                onLeaveCancel={() => {
                    if (!isLeaving) {
                        setLeaveOpen(false);
                    }
                }}
                onLeaveConfirm={handleLeave}
            />
        );
    }

    if (!isOpened) {
        return (
            <EnvelopeView
                activity={activity}
                scrubbed={scrubbed}
                status={status}
                onOpen={() => setIsOpened(true)}
            />
        );
    }

    return (
        <GiftView
            data={data}
            scrubbed={scrubbed}
            noteDraft={noteDraft}
            isSavingNote={isSavingNote}
            checkinBusy={checkinBusy}
            onNoteChange={setNoteDraft}
            onSaveNote={handleSaveNote}
            onCheckin={handleCheckin}
            onCopyAddress={handleCopyAddress}
        />
    );
}
