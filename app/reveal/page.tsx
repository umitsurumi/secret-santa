"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
    ArrowLeft,
    ArrowRight,
    Loader2,
    Search,
    Ticket,
    Trash2,
} from "lucide-react";
import { useToast } from "@/components/ui/toast";
import {
    getActiveParticipantKey,
    listParticipantSessions,
    removeParticipantSession,
    saveParticipantSession,
    setActiveParticipantKey,
    type ParticipantSession,
} from "@/lib/local-vault";
import { normalizeKey } from "@/lib/utils";

interface RevealResponse {
    success?: boolean;
    error?: string;
    data?: {
        activity: { id: string; name: string };
        participant: { id: string; nickname: string };
    };
}

export default function RevealEntryPage() {
    const router = useRouter();
    const toast = useToast();
    const [key, setKey] = useState("");
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState("");
    const [sessions, setSessions] = useState<ParticipantSession[]>([]);
    const [activeKey, setActiveKey] = useState<string | null>(null);

    useEffect(() => {
        setSessions(listParticipantSessions());
        setActiveKey(getActiveParticipantKey());
    }, []);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const normalized = normalizeKey(key);

        if (!normalized) {
            setError("请输入参与者密钥");
            toast.error("请输入参与者密钥");
            return;
        }

        setIsLoading(true);
        setError("");

        try {
            const res = await fetch("/api/reveal", {
                headers: { "X-Participant-Key": normalized },
                cache: "no-store",
            });
            const payload = (await res.json().catch(() => null)) as
                | RevealResponse
                | null;

            if (!res.ok || !payload?.success || !payload.data) {
                throw new Error(
                    payload?.error || "查询失败，请检查密钥是否正确"
                );
            }

            saveParticipantSession({
                participantKey: normalized,
                nickname: payload.data.participant.nickname,
                activityId: payload.data.activity.id,
                activityName: payload.data.activity.name,
            });
            setActiveParticipantKey(normalized);
            router.push("/reveal/view");
        } catch (err) {
            const message =
                err instanceof Error ? err.message : "查询失败，请稍后重试";
            setError(message);
            toast.error(message);
            setIsLoading(false);
        }
    };

    const handlePaste = async () => {
        try {
            const text = await navigator.clipboard.readText();
            if (!text.trim()) {
                toast.info("剪贴板中没有可粘贴的内容");
                return;
            }
            setKey(text.trim());
            toast.success("已粘贴参与者密钥");
        } catch {
            toast.error("无法读取剪贴板，请长按输入框手动粘贴");
        }
    };

    const handleEnterSession = (session: ParticipantSession) => {
        setActiveParticipantKey(session.participantKey);
        router.push("/reveal/view");
    };

    const handleRemoveSession = (session: ParticipantSession) => {
        removeParticipantSession(session.participantKey);
        setSessions(listParticipantSessions());
        setActiveKey(getActiveParticipantKey());
        toast.success("已从本机移除，不影响服务端报名");
    };

    return (
        <main className="min-h-screen bg-festive-gradient flex items-center justify-center p-6">
            <div className="w-full max-w-md">
                <div className="mb-6 flex items-center justify-between">
                    <Link
                        href="/"
                        className="glass-panel flex items-center gap-2 rounded-full px-4 py-2 text-sm text-white/80 transition-colors hover:bg-white/10"
                    >
                        <ArrowLeft className="h-4 w-4" />
                        返回首页
                    </Link>
                    <span className="text-xs uppercase tracking-widest text-white/40">
                        Player
                    </span>
                </div>

                {sessions.length > 0 && (
                    <div className="glass-panel mb-6 rounded-2xl p-5">
                        <div className="mb-3 flex items-center gap-2">
                            <Ticket className="h-4 w-4 text-christmas-gold" />
                            <h2 className="text-sm font-medium text-white">
                                本机票根
                            </h2>
                            <span className="text-xs text-white/40">
                                {sessions.length} 张
                            </span>
                        </div>
                        <ul className="space-y-2">
                            {sessions.map((session) => {
                                const isActive =
                                    session.participantKey === activeKey;
                                return (
                                    <li
                                        key={session.participantKey}
                                        className="flex items-center gap-2 rounded-xl border border-white/10 bg-black/20 px-3 py-2"
                                    >
                                        <button
                                            type="button"
                                            onClick={() =>
                                                handleEnterSession(session)
                                            }
                                            className="flex min-w-0 flex-1 items-center gap-2 text-left"
                                        >
                                            <span className="min-w-0 flex-1">
                                                <span className="block truncate text-sm font-medium text-white">
                                                    {session.nickname ||
                                                        "未命名参与者"}
                                                </span>
                                                <span className="block truncate text-xs text-white/45">
                                                    {session.activityName}
                                                </span>
                                            </span>
                                            {isActive && (
                                                <span className="shrink-0 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] text-emerald-300">
                                                    当前
                                                </span>
                                            )}
                                            <ArrowRight className="h-4 w-4 shrink-0 text-white/40" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                handleRemoveSession(session)
                                            }
                                            aria-label={`从本机移除 ${session.nickname}`}
                                            title="从本机移除"
                                            className="shrink-0 rounded-lg p-1.5 text-white/35 transition-colors hover:bg-red-500/10 hover:text-red-300"
                                        >
                                            <Trash2 className="h-4 w-4" />
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                        <p className="mt-3 text-[11px] text-white/35">
                            仅清除本机记录，不影响服务端报名；请妥善保管票根密钥。
                        </p>
                    </div>
                )}

                <div className="glass-panel rounded-2xl border-t border-white/20 p-8 shadow-2xl">
                    <div className="mb-8 text-center">
                        <h1 className="mb-2 font-serif text-3xl font-bold text-white">
                            查看你的匹配结果
                        </h1>
                        <p className="text-sm text-white/60">
                            输入您的参与者密钥 (Participant Key) 查看结果
                        </p>
                    </div>

                    <form onSubmit={handleSubmit} className="space-y-6">
                        <div>
                            <label
                                htmlFor="key"
                                className="mb-2 block text-xs font-medium uppercase tracking-wider text-white/80"
                            >
                                参与者密钥
                            </label>
                            <div className="relative">
                                <input
                                    type="text"
                                    id="key"
                                    value={key}
                                    onChange={(e) => setKey(e.target.value)}
                                    placeholder="例如: par_..."
                                    autoComplete="off"
                                    autoCapitalize="off"
                                    spellCheck={false}
                                    className="w-full rounded-lg border border-white/10 bg-black/20 px-4 py-3 pr-16 text-white placeholder-white/20 transition-all focus:border-transparent focus:outline-none focus:ring-2 focus:ring-christmas-gold"
                                />
                                <button
                                    type="button"
                                    onClick={handlePaste}
                                    className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-christmas-gold transition-colors hover:text-white"
                                >
                                    粘贴
                                </button>
                            </div>
                        </div>

                        {error && (
                            <div className="rounded-lg border border-red-500/30 bg-red-500/20 p-3 text-center text-sm text-red-200">
                                {error}
                            </div>
                        )}

                        <button
                            type="submit"
                            disabled={isLoading || !key.trim()}
                            className="flex w-full items-center justify-center gap-2 rounded-xl bg-christmas-gold py-3.5 font-bold text-christmas-red shadow-lg shadow-christmas-gold/20 transition-all hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            {isLoading ? (
                                <Loader2 className="h-5 w-5 animate-spin" />
                            ) : (
                                <>
                                    <Search className="h-5 w-5" />
                                    查看结果
                                </>
                            )}
                        </button>
                    </form>

                    <div className="mt-8 border-t border-white/10 pt-6 text-center">
                        <p className="text-xs text-white/40">
                            找不到 Key? 请联系活动房主协助找回。
                        </p>
                    </div>
                </div>
            </div>
        </main>
    );
}
