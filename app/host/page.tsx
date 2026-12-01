"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
    ArrowLeft,
    ArrowRight,
    Key,
    Loader2,
    Trash2,
} from "lucide-react";
import { useToast } from "@/components/ui/toast";
import {
    listHostSessions,
    removeHostSession,
    saveHostSession,
    type HostSession,
} from "@/lib/local-vault";
import { normalizeKey } from "@/lib/utils";

interface ActivitiesResponse {
    success?: boolean;
    error?: string;
    data?: {
        id: string;
        name: string;
    };
}

export default function HostEnterPage() {
    const [adminKey, setAdminKey] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [sessions, setSessions] = useState<HostSession[]>([]);
    const router = useRouter();
    const toast = useToast();

    useEffect(() => {
        setSessions(listHostSessions());
    }, []);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const normalized = normalizeKey(adminKey);

        if (!normalized) {
            setError("请输入 Admin Key");
            toast.error("请输入 Admin Key");
            return;
        }

        setLoading(true);
        setError("");

        try {
            const res = await fetch("/api/activities", {
                headers: { "X-Admin-Key": normalized },
                cache: "no-store",
            });
            const payload = (await res.json().catch(() => null)) as
                | ActivitiesResponse
                | null;

            if (!res.ok || !payload?.success || !payload.data) {
                throw new Error(payload?.error || "无效的 Admin Key");
            }

            const activityId = normalizeKey(payload.data.id);
            saveHostSession({
                activityId,
                adminKey: normalized,
                activityName: payload.data.name,
            });
            router.push(`/host/${activityId}/dashboard`);
        } catch (err) {
            const message =
                err instanceof Error ? err.message : "验证失败，请稍后重试";
            setError(message);
            toast.error(message);
            setLoading(false);
        }
    };

    const handleRemoveSession = (session: HostSession) => {
        removeHostSession(session.activityId);
        setSessions(listHostSessions());
        toast.success("已从本机移除该活动，不影响服务端数据");
    };

    return (
        <main className="min-h-screen bg-festive-gradient flex items-center justify-center p-6">
            <div className="flex min-h-[600px] w-full max-w-md flex-col">
                <div className="mb-8 flex items-center gap-4">
                    <Link
                        href="/"
                        className="glass-panel rounded-full p-2 transition-colors hover:bg-white/10"
                        aria-label="返回首页"
                    >
                        <ArrowLeft className="h-5 w-5 text-white" />
                    </Link>
                    <span className="font-serif text-xl tracking-wide text-white">
                        房主管理入口
                    </span>
                </div>

                {sessions.length > 0 && (
                    <div className="glass-panel mb-6 rounded-2xl p-5">
                        <div className="mb-3 flex items-center gap-2">
                            <Key className="h-4 w-4 text-christmas-gold" />
                            <h2 className="text-sm font-medium text-white">
                                本机管理的活动
                            </h2>
                            <span className="text-xs text-white/40">
                                {sessions.length} 个
                            </span>
                        </div>
                        <ul className="space-y-2">
                            {sessions.map((session) => (
                                <li
                                    key={session.activityId}
                                    className="flex items-center gap-2 rounded-xl border border-white/10 bg-black/20 px-3 py-2"
                                >
                                    <button
                                        type="button"
                                        onClick={() =>
                                            router.push(
                                                `/host/${session.activityId}/dashboard`
                                            )
                                        }
                                        className="flex min-w-0 flex-1 items-center gap-2 text-left"
                                    >
                                        <span className="min-w-0 flex-1">
                                            <span className="block truncate text-sm font-medium text-white">
                                                {session.activityName ||
                                                    "未命名活动"}
                                            </span>
                                            <span className="block truncate font-mono text-[10px] text-white/35">
                                                {session.activityId}
                                            </span>
                                        </span>
                                        <ArrowRight className="h-4 w-4 shrink-0 text-white/40" />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            handleRemoveSession(session)
                                        }
                                        aria-label={`从本机移除 ${session.activityName}`}
                                        title="从本机移除"
                                        className="shrink-0 rounded-lg p-1.5 text-white/35 transition-colors hover:bg-red-500/10 hover:text-red-300"
                                    >
                                        <Trash2 className="h-4 w-4" />
                                    </button>
                                </li>
                            ))}
                        </ul>
                        <p className="mt-3 text-[11px] text-white/35">
                            仅清除本机缓存，不会删除服务端活动。
                        </p>
                    </div>
                )}

                <div className="glass-panel flex flex-1 flex-col rounded-3xl p-6">
                    <h3 className="mb-6 text-sm font-medium uppercase tracking-wider text-white/60">
                        输入管理员密钥
                    </h3>

                    <form
                        onSubmit={handleSubmit}
                        className="flex flex-1 flex-col space-y-6"
                    >
                        <div className="space-y-2">
                            <label className="ml-1 flex items-center gap-2 text-sm text-white">
                                <Key className="h-4 w-4 text-christmas-gold" />
                                管理员密钥
                            </label>
                            <input
                                type="text"
                                value={adminKey}
                                onChange={(e) => setAdminKey(e.target.value)}
                                placeholder="例如: adm_..."
                                autoComplete="off"
                                autoCapitalize="off"
                                spellCheck={false}
                                className="glass-input w-full rounded-xl p-4 text-white placeholder-white/30 transition-all focus:shadow-[0_0_20px_rgba(255,255,255,0.1)]"
                                required
                                autoFocus
                            />
                            <p className="mt-2 text-xs text-white/40">
                                请粘贴创建活动时保存的 Admin Key。
                            </p>
                        </div>

                        {error && (
                            <div className="rounded-lg border border-red-500/50 bg-red-500/20 p-3">
                                <p className="text-center text-sm text-red-200">
                                    {error}
                                </p>
                            </div>
                        )}

                        <div className="mt-auto border-t border-white/10 pt-6">
                            <button
                                type="submit"
                                disabled={loading}
                                className="flex w-full items-center justify-center gap-2 rounded-xl bg-linear-to-r from-christmas-gold to-yellow-600 py-4 font-bold text-white shadow-lg transition-all hover:scale-[1.02] hover:shadow-xl disabled:cursor-not-allowed disabled:opacity-70"
                            >
                                {loading ? (
                                    <>
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                        验证中...
                                    </>
                                ) : (
                                    <>
                                        进入管理后台
                                        <Key className="h-4 w-4" />
                                    </>
                                )}
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        </main>
    );
}
