"use client";

import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
    AtSign,
    CalendarX,
    Check,
    Home,
    Loader2,
    Lock,
    Sparkles,
} from "lucide-react";
import { isActivityExpired, normalizeKey } from "@/lib/utils";
import {
    saveParticipantSession,
    setActiveParticipantKey,
} from "@/lib/local-vault";

interface ActivityInfo {
    id: string;
    name: string;
    description: string | null;
    status: "OPEN" | "MATCHED" | "REVEALED";
    deadline: string;
    scrubbedAt: string | null;
}

interface BlockInfo {
    title: string;
    message: string;
}

const REQUIRED_FIELDS = [
    { name: "nickname", label: "昵称" },
    { name: "realName", label: "收件人姓名" },
    { name: "phone", label: "手机号" },
    { name: "address", label: "收货地址" },
    { name: "noteToSanta", label: "给送礼人的愿望清单" },
] as const;

export default function RegistrationPage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const { id: rawId } = use(params);
    const inviteCode = normalizeKey(rawId);
    const router = useRouter();
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [error, setError] = useState("");
    const [activityInfo, setActivityInfo] = useState<ActivityInfo | null>(null);
    const [loadingActivity, setLoadingActivity] = useState(true);
    const [blocked, setBlocked] = useState<BlockInfo | null>(null);
    const [formData, setFormData] = useState({
        nickname: "",
        socialAccount: "",
        realName: "",
        phone: "",
        address: "",
        noteToSanta: "",
        noteToTarget: "",
    });

    useEffect(() => {
        let cancelled = false;

        const fetchActivity = async () => {
            setLoadingActivity(true);
            setBlocked(null);
            setActivityInfo(null);

            if (!inviteCode) {
                setBlocked({
                    title: "邀请码无效",
                    message: "链接中缺少有效的活动邀请码，请向房主确认后再试。",
                });
                setLoadingActivity(false);
                return;
            }

            try {
                const res = await fetch(
                    `/api/activities/${encodeURIComponent(inviteCode)}`
                );
                const data = await res.json();

                if (cancelled) {
                    return;
                }

                if (!res.ok) {
                    setBlocked({
                        title:
                            res.status === 404
                                ? "活动不存在"
                                : "无法加载活动",
                        message:
                            res.status === 404
                                ? "邀请码无效或活动不存在，请确认链接是否完整。"
                                : data.error ||
                                  "暂时无法加载活动信息，请稍后重试。",
                    });
                    return;
                }

                const activity = data.data as ActivityInfo | undefined;

                if (
                    !activity ||
                    typeof activity.deadline !== "string" ||
                    typeof activity.status !== "string"
                ) {
                    setBlocked({
                        title: "无法加载活动",
                        message: "活动信息不完整，请稍后重试或联系活动房主。",
                    });
                    return;
                }

                if (activity.scrubbedAt !== null) {
                    setBlocked({
                        title: "活动已结束归档",
                        message:
                            "房主已清除本次活动的敏感信息，活动不再接受报名或修改资料，仅保留祝福留念。",
                    });
                    return;
                }

                if (activity.status !== "OPEN") {
                    setBlocked({
                        title: "报名已截止",
                        message:
                            activity.status === "REVEALED"
                                ? "活动已经揭晓，报名通道已关闭。"
                                : "房主已经开始抽选，报名通道已关闭。",
                    });
                    return;
                }

                const deadline = new Date(activity.deadline);

                if (Number.isNaN(deadline.getTime())) {
                    setBlocked({
                        title: "无法加载活动",
                        message: "活动截止时间异常，请联系活动房主确认。",
                    });
                    return;
                }

                if (isActivityExpired(deadline)) {
                    setBlocked({
                        title: "报名已截止",
                        message:
                            "本次活动的报名截止时间已过，无法继续提交资料。",
                    });
                    return;
                }

                setActivityInfo(activity);
            } catch (err) {
                console.error("Error fetching activity:", err);

                if (!cancelled) {
                    setBlocked({
                        title: "网络异常",
                        message: "暂时无法确认活动状态，请检查网络后重试。",
                    });
                }
            } finally {
                if (!cancelled) {
                    setLoadingActivity(false);
                }
            }
        };

        fetchActivity();

        return () => {
            cancelled = true;
        };
    }, [inviteCode]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (isSubmitting || !activityInfo) {
            return;
        }

        const payload = {
            nickname: formData.nickname.trim(),
            socialAccount: formData.socialAccount.trim(),
            realName: formData.realName.trim(),
            phone: formData.phone.trim(),
            address: formData.address.trim(),
            noteToSanta: formData.noteToSanta.trim(),
            noteToTarget: formData.noteToTarget.trim(),
        };

        const missing = REQUIRED_FIELDS.find(
            (field) => !payload[field.name]
        );

        if (missing) {
            setError(`请填写${missing.label}`);
            return;
        }

        setIsSubmitting(true);
        setError("");

        try {
            const res = await fetch("/api/participants", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    activityId: inviteCode,
                    ...payload,
                    socialAccount: payload.socialAccount || null,
                    noteToTarget: payload.noteToTarget || null,
                }),
            });

            const data = await res.json();

            if (!res.ok) {
                throw new Error(data.error || "报名失败");
            }

            const participantKey = data.data?.participantKey as
                | string
                | undefined;

            if (!participantKey) {
                throw new Error("报名结果异常，请联系活动房主确认");
            }

            saveParticipantSession({
                participantKey,
                nickname: data.data.nickname,
                activityId: inviteCode,
                activityName: data.data.activityName,
            });
            setActiveParticipantKey(participantKey);

            // 干净路径：Participant Key 只保存在本机，不放进地址栏
            router.push("/join/success");
        } catch (err) {
            setError(err instanceof Error ? err.message : "报名失败，请重试");
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleChange = (
        e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
    ) => {
        setFormData({
            ...formData,
            [e.target.name]: e.target.value,
        });
        setError("");
    };

    if (loadingActivity) {
        return (
            <div className="min-h-screen bg-christmas-dark flex items-center justify-center p-8 bg-[radial-gradient(circle_at_50%_10%,#1a4d33_0%,#051610_100%)]">
                <div className="max-w-md w-full mx-auto bg-christmas-glass/30 backdrop-blur-lg rounded-3xl border border-white/10 shadow-2xl overflow-hidden relative">
                    <Link
                        href="/"
                        className="absolute top-5 left-5 text-white/50 hover:text-white transition-colors"
                        aria-label="返回首页"
                    >
                        <Home className="w-5 h-5" />
                    </Link>
                    <div className="min-h-[360px] flex flex-col items-center justify-center gap-4 p-8 text-center">
                        <Loader2 className="w-8 h-8 text-christmas-gold animate-spin" />
                        <p className="text-white/70 text-sm">
                            正在确认活动状态…
                        </p>
                    </div>
                </div>
            </div>
        );
    }

    if (blocked) {
        return (
            <div className="min-h-screen bg-christmas-dark flex items-center justify-center p-8 bg-[radial-gradient(circle_at_50%_10%,#1a4d33_0%,#051610_100%)]">
                <div className="max-w-md w-full mx-auto bg-christmas-glass/30 backdrop-blur-lg rounded-3xl border border-white/10 shadow-2xl overflow-hidden relative">
                    <Link
                        href="/"
                        className="absolute top-5 left-5 text-white/50 hover:text-white transition-colors"
                        aria-label="返回首页"
                    >
                        <Home className="w-5 h-5" />
                    </Link>
                    <div className="min-h-[360px] flex flex-col items-center justify-center gap-5 p-8 text-center">
                        <div className="w-16 h-16 rounded-full bg-white/5 border border-white/10 flex items-center justify-center">
                            <CalendarX className="w-7 h-7 text-christmas-gold" />
                        </div>
                        <div className="space-y-2">
                            <h1 className="text-xl text-white font-serif font-bold">
                                {blocked.title}
                            </h1>
                            <p className="text-white/60 text-sm leading-relaxed">
                                {blocked.message}
                            </p>
                        </div>
                        <Link
                            href="/"
                            className="w-full bg-white text-slate-900 font-bold py-3.5 rounded-xl hover:bg-gray-100 transition-colors flex items-center justify-center gap-2"
                        >
                            <Home className="w-4 h-4" />
                            返回首页
                        </Link>
                        <p className="text-white/35 text-xs">
                            如果你认为这是误判，请联系活动房主确认。
                        </p>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-christmas-dark flex items-center justify-center p-8 bg-[radial-gradient(circle_at_50%_10%,#1a4d33_0%,#051610_100%)]">
            <div className="max-w-md w-full mx-auto bg-christmas-glass/30 backdrop-blur-lg rounded-3xl border border-white/10 shadow-2xl overflow-hidden relative">
                <form
                    onSubmit={handleSubmit}
                    className="flex flex-col relative z-10"
                >
                    {/* Sticky Header */}
                    <div className="px-6 py-4 border-b border-white/5 flex justify-between items-center bg-[#0d2119]/80 backdrop-blur-md sticky top-0 z-50">
                        <div className="min-w-0">
                            <h3 className="text-white font-serif text-lg">
                                填写详细信息
                            </h3>
                            <p className="text-xs text-white/40 truncate">
                                {activityInfo?.name ?? "参加 Secret Santa"}
                            </p>
                        </div>
                        <div className="shrink-0 rounded-full bg-christmas-gold/20 px-2.5 py-1 text-[10px] text-christmas-gold font-bold">
                            报名中
                        </div>
                    </div>

                    {/* Activity Description */}
                    {activityInfo?.description && (
                        <div className="px-6 py-4 border-b border-white/5 bg-[#0d2119]/60">
                            <div className="flex items-start gap-2">
                                <span className="text-white/60 text-xs uppercase tracking-wider shrink-0">
                                    活动备注:
                                </span>
                                <p className="text-white/80 text-sm flex-1 whitespace-pre-wrap">
                                    {activityInfo.description}
                                </p>
                            </div>
                        </div>
                    )}

                    <div className="px-6 py-6 space-y-8">
                        {/* Public Profile Section */}
                        <div className="space-y-4">
                            <div className="flex items-center gap-2 mb-2">
                                <span className="bg-blue-500/20 text-blue-300 text-[10px] px-2 py-0.5 rounded border border-blue-500/30">
                                    公开
                                </span>
                                <h4 className="text-white text-sm font-medium">
                                    谁在参与?
                                </h4>
                            </div>

                            <div className="space-y-3">
                                <input
                                    name="nickname"
                                    value={formData.nickname}
                                    onChange={handleChange}
                                    type="text"
                                    placeholder="昵称 (大家怎么称呼你)"
                                    className="w-full glass-input p-3 rounded-lg text-sm bg-black/20"
                                />
                                <div className="relative">
                                    <AtSign className="absolute left-3 top-3 w-4 h-4 text-white/30" />
                                    <input
                                        name="socialAccount"
                                        value={formData.socialAccount}
                                        onChange={handleChange}
                                        type="text"
                                        placeholder="社交账号 (可选)"
                                        className="w-full glass-input p-3 pl-10 rounded-lg text-sm bg-black/20"
                                    />
                                </div>
                            </div>
                        </div>

                        {/* Private Data Section */}
                        <div className="glass-panel p-5 rounded-xl border-l-2 border-l-christmas-gold relative overflow-hidden">
                            <div className="absolute top-0 right-0 p-2 opacity-10 pointer-events-none">
                                <Lock className="w-24 h-24 text-white" />
                            </div>
                            <div className="flex items-center gap-2 mb-4">
                                <span className="bg-christmas-gold/20 text-christmas-gold text-[10px] px-2 py-0.5 rounded border border-christmas-gold/30 flex items-center gap-1">
                                    <Lock className="w-3 h-3" /> 加密存储
                                </span>
                                <h4 className="text-white text-sm font-medium">
                                    收礼信息
                                </h4>
                            </div>

                            <div className="space-y-3 relative z-10">
                                <input
                                    name="realName"
                                    value={formData.realName}
                                    onChange={handleChange}
                                    type="text"
                                    placeholder="收件人"
                                    className="w-full glass-input p-3 rounded-lg text-sm bg-black/40"
                                />
                                <input
                                    name="phone"
                                    value={formData.phone}
                                    onChange={handleChange}
                                    type="tel"
                                    placeholder="手机号"
                                    className="w-full glass-input p-3 rounded-lg text-sm bg-black/40"
                                />
                                <textarea
                                    name="address"
                                    value={formData.address}
                                    onChange={handleChange}
                                    placeholder="收货地址 (仅你的 Secret Santa 可见)"
                                    className="w-full glass-input p-3 rounded-lg text-sm bg-black/40 h-20 resize-none"
                                ></textarea>
                            </div>
                        </div>

                        {/* Note to Santa (Wishes) */}
                        <div className="space-y-2">
                            <label className="text-white text-sm flex items-center gap-2">
                                <Sparkles className="w-4 h-4 text-christmas-gold" />
                                给送礼人的备注（愿望清单）
                            </label>
                            <div className="bg-[#fffdf5] rounded-lg p-1 relative shadow-inner">
                                <div className="border border-dashed border-gray-300 rounded p-3 h-28">
                                    <textarea
                                        name="noteToSanta"
                                        value={formData.noteToSanta}
                                        onChange={handleChange}
                                        className="w-full h-full bg-transparent text-gray-700 text-sm focus:outline-none resize-none leading-relaxed placeholder-gray-400"
                                        placeholder="告诉你的神秘圣诞老人你喜欢什么？例如：我喜欢蓝色，尺码M，讨厌巧克力..."
                                    ></textarea>
                                </div>
                            </div>
                            <p className="text-xs text-white/50">
                                这段留言将展示给你的送礼人，帮助TA挑选礼物。
                            </p>
                        </div>

                        {/* Note to Target (Blessing) */}
                        <div className="space-y-2">
                            <label className="text-white text-sm flex items-center gap-2">
                                <Sparkles className="w-4 h-4 text-christmas-gold" />
                                给收礼人的祝福语（选填）
                            </label>
                            <div className="bg-[#fffdf5] rounded-lg p-1 relative shadow-inner">
                                <div className="border border-dashed border-gray-300 rounded p-3 h-28">
                                    <textarea
                                        name="noteToTarget"
                                        value={formData.noteToTarget}
                                        onChange={handleChange}
                                        className="w-full h-full bg-transparent text-gray-700 text-sm focus:outline-none resize-none leading-relaxed placeholder-gray-400"
                                        placeholder="给那个你将要送礼的幸运儿留一句祝福吧！例如：圣诞快乐！希望你喜欢这份礼物..."
                                    ></textarea>
                                </div>
                            </div>
                            <p className="text-xs text-white/50">
                                可以先留空，抽选知道送给谁后再写；提交后也能在结果页补充或修改。
                            </p>
                        </div>

                        {error && (
                            <div
                                role="alert"
                                className="bg-red-500/20 border border-red-500/50 rounded-lg p-3"
                            >
                                <p className="text-red-200 text-sm text-center">
                                    {error}
                                </p>
                            </div>
                        )}
                    </div>

                    {/* Footer Action */}
                    <div className="w-full p-6 bg-linear-to-t from-black/90 to-transparent">
                        <button
                            type="submit"
                            disabled={isSubmitting}
                            className="w-full bg-christmas-gold hover:bg-amber-400 text-pine font-bold py-4 rounded-xl shadow-xl flex items-center justify-center gap-2 text-slate-900 transition-colors disabled:opacity-70 disabled:cursor-not-allowed"
                        >
                            {isSubmitting ? (
                                <>
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                    提交中...
                                </>
                            ) : (
                                <>
                                    确认提交
                                    <Check className="w-4 h-4" />
                                </>
                            )}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
