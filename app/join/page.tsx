"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Ticket, ArrowRight, ArrowLeft, Loader2 } from "lucide-react";
import Link from "next/link";
import { isActivityExpired, normalizeKey } from "@/lib/utils";

interface ActivityLookup {
    id: string;
    name: string;
    status: "OPEN" | "MATCHED" | "REVEALED";
    deadline: string;
    scrubbedAt: string | null;
}

export default function JoinPage() {
    const router = useRouter();
    const [inviteCode, setInviteCode] = useState("");
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState("");

    const handleJoin = async (e: React.FormEvent) => {
        e.preventDefault();

        if (isLoading) {
            return;
        }

        const code = normalizeKey(inviteCode);

        if (!code) {
            setError("请输入邀请码");
            return;
        }

        setIsLoading(true);
        setError("");

        try {
            const res = await fetch(
                `/api/activities/${encodeURIComponent(code)}`
            );
            const data = await res.json();

            if (!res.ok) {
                throw new Error(
                    res.status === 404
                        ? "邀请码无效或活动不存在，请核对后重试"
                        : data.error || "验证失败，请重试"
                );
            }

            const activity = data.data as ActivityLookup;

            if (activity.scrubbedAt !== null) {
                throw new Error("该活动的敏感信息已清除，已停止报名");
            }

            if (activity.status !== "OPEN") {
                throw new Error("该活动已停止报名（抽选已开始或活动已揭晓）");
            }

            if (isActivityExpired(new Date(activity.deadline))) {
                throw new Error("该活动报名已截止");
            }

            // 跳转到报名表单（使用去除前缀后的邀请码）
            router.push(`/join/${encodeURIComponent(code)}`);
        } catch (err) {
            setError(err instanceof Error ? err.message : "验证失败，请重试");
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-christmas-dark flex items-center justify-center p-8 bg-[radial-gradient(circle_at_50%_10%,#1a4d33_0%,#051610_100%)]">
            <div className="max-w-md w-full mx-auto bg-christmas-glass/30 backdrop-blur-lg rounded-3xl border border-white/10 shadow-2xl overflow-hidden relative">
                {/* Decorative Snow */}
                <div className="absolute top-10 left-10 w-2 h-2 bg-white/20 rounded-full blur-[1px]"></div>
                <div className="absolute top-20 right-20 w-3 h-3 bg-white/10 rounded-full blur-[2px]"></div>

                <div className="p-8 relative z-10">
                    <Link
                        href="/"
                        className="absolute top-6 left-6 text-white/60 hover:text-white transition-colors"
                        aria-label="返回首页"
                    >
                        <ArrowLeft className="w-6 h-6" />
                    </Link>

                    <div className="text-center space-y-8">
                        <div className="inline-flex w-20 h-20 rounded-full bg-white/5 border border-white/10 items-center justify-center shadow-[0_0_30px_rgba(255,255,255,0.05)]">
                            <Ticket className="w-8 h-8 text-christmas-gold" />
                        </div>

                        <div>
                            <h2 className="text-2xl text-white font-serif font-bold mb-2">
                                已有邀请码？
                            </h2>
                            <p className="text-white/50 text-sm">
                                请输入房间邀请码加入活动
                            </p>
                        </div>

                        <form onSubmit={handleJoin} className="space-y-4">
                            <input
                                type="text"
                                placeholder="inv_... 或直接输入邀请码"
                                value={inviteCode}
                                onChange={(e) => {
                                    setInviteCode(e.target.value);
                                    setError("");
                                }}
                                autoFocus
                                autoCapitalize="off"
                                autoCorrect="off"
                                spellCheck={false}
                                aria-label="活动邀请码"
                                className="w-full text-center text-2xl font-mono tracking-widest bg-transparent border-b-2 border-white/20 pb-4 text-white focus:outline-none focus:border-christmas-gold placeholder-white/10 placeholder:text-base placeholder:tracking-normal transition-colors"
                            />
                            {error && (
                                <p
                                    role="alert"
                                    className="text-christmas-red text-sm"
                                >
                                    {error}
                                </p>
                            )}

                            <button
                                type="submit"
                                disabled={isLoading}
                                className="w-full bg-white text-pine font-bold py-4 rounded-xl shadow-lg mt-8 flex items-center justify-center gap-2 hover:bg-gray-100 transition-all active:scale-95 disabled:opacity-70 disabled:cursor-not-allowed text-slate-900"
                            >
                                {isLoading ? (
                                    <>
                                        <Loader2 className="w-4 h-4 animate-spin" />
                                        验证中...
                                    </>
                                ) : (
                                    <>
                                        验证并加入
                                        <ArrowRight className="w-4 h-4" />
                                    </>
                                )}
                            </button>
                        </form>
                    </div>
                </div>
            </div>
        </div>
    );
}
