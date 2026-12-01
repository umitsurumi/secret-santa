"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
    ArrowRight,
    Check,
    Copy,
    Gift,
    Home,
    Loader2,
    Printer,
    ShieldCheck,
    Snowflake,
} from "lucide-react";
import { useToast } from "@/components/ui/toast";
import { copyToClipboard } from "@/lib/clipboard";
import {
    getActiveParticipantKey,
    getParticipantSession,
    saveParticipantSession,
    setActiveParticipantKey,
} from "@/lib/local-vault";
import { addKeyPrefix, deriveTicketNumber, normalizeKey } from "@/lib/utils";

interface TicketInfo {
    participantKey: string;
    nickname: string;
    activityName: string;
}

function TicketContent() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const toast = useToast();
    const [ticket, setTicket] = useState<TicketInfo | null>(null);
    const [loading, setLoading] = useState(true);
    const [copied, setCopied] = useState(false);

    const legacyKey = searchParams.get("key");
    const legacyNickname = searchParams.get("nickname");
    const legacyActivityName = searchParams.get("activityName");

    useEffect(() => {
        const normalizedLegacyKey = legacyKey ? normalizeKey(legacyKey) : "";

        if (normalizedLegacyKey) {
            // 兼容旧链接：先落入本机仓库，再立刻擦除地址栏中的 Key
            const saved = saveParticipantSession({
                participantKey: normalizedLegacyKey,
                nickname: legacyNickname?.trim() || "Guest",
                activityName:
                    legacyActivityName?.trim() || "Secret Santa",
            });
            setActiveParticipantKey(normalizedLegacyKey);
            setTicket({
                participantKey: saved.participantKey,
                nickname: saved.nickname,
                activityName: saved.activityName,
            });
            setLoading(false);
            router.replace("/join/success");
            return;
        }

        const activeKey = getActiveParticipantKey();

        if (activeKey) {
            const session = getParticipantSession(activeKey);

            if (session) {
                setTicket({
                    participantKey: session.participantKey,
                    nickname: session.nickname,
                    activityName: session.activityName,
                });
            } else {
                setTicket({
                    participantKey: activeKey,
                    nickname: "Guest",
                    activityName: "Secret Santa",
                });
            }
        }

        setLoading(false);
    }, [legacyKey, legacyNickname, legacyActivityName, router]);

    const handleCopy = async () => {
        if (!ticket) return;

        const copiedOk = await copyToClipboard(
            addKeyPrefix(ticket.participantKey, "participant")
        );

        if (copiedOk) {
            toast.success("票根密钥已复制");
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1800);
        } else {
            toast.error("复制失败，请长按手动选择复制");
        }
    };

    if (loading) {
        return (
            <div className="max-w-md w-full mx-auto bg-christmas-glass/30 backdrop-blur-lg rounded-3xl border border-white/10 shadow-2xl overflow-hidden relative">
                <div className="min-h-[360px] flex flex-col items-center justify-center gap-4 p-8 text-center">
                    <Loader2 className="w-8 h-8 text-christmas-gold animate-spin" />
                    <p className="text-white/70 text-sm">正在读取本机票根…</p>
                </div>
            </div>
        );
    }

    if (!ticket) {
        return (
            <div className="max-w-md w-full mx-auto bg-christmas-glass/30 backdrop-blur-lg rounded-3xl border border-white/10 shadow-2xl overflow-hidden relative">
                <div className="min-h-[360px] flex flex-col items-center justify-center gap-5 p-8 text-center">
                    <div className="w-16 h-16 rounded-full bg-white/5 border border-white/10 flex items-center justify-center">
                        <Snowflake className="w-7 h-7 text-christmas-gold" />
                    </div>
                    <div className="space-y-2">
                        <h1 className="text-xl text-white font-serif font-bold">
                            暂未找到本机票根
                        </h1>
                        <p className="text-white/60 text-sm leading-relaxed">
                            票根只保存在当前浏览器。如果你刚在其他设备报名，请输入 Participant Key 找回。
                        </p>
                    </div>
                    <Link
                        href="/reveal"
                        className="w-full bg-christmas-gold hover:bg-amber-400 text-slate-900 font-bold py-3.5 rounded-xl transition-colors flex items-center justify-center gap-2"
                    >
                        输入 Participant Key
                        <ArrowRight className="w-4 h-4" />
                    </Link>
                    <Link
                        href="/"
                        className="text-white/40 text-xs hover:text-white/60 transition-colors flex items-center gap-1"
                    >
                        <Home className="w-3.5 h-3.5" />
                        返回首页
                    </Link>
                </div>
            </div>
        );
    }

    const participantKeyDisplay = addKeyPrefix(
        ticket.participantKey,
        "participant"
    );
    const ticketNumber = deriveTicketNumber(ticket.participantKey);

    return (
        <div className="max-w-md w-full mx-auto bg-christmas-glass/30 backdrop-blur-lg rounded-3xl border border-white/10 shadow-2xl overflow-hidden relative">
            <div className="flex-1 flex flex-col items-center pt-8 px-6 relative z-10">
                <h2 className="text-white font-serif text-2xl mb-2 text-center">
                    报名成功！
                </h2>
                <p className="text-white/60 text-xs text-center mb-6 max-w-[220px]">
                    请务必保存下方票根，它是你查看礼物进度和抽选结果的唯一凭证。
                </p>

                {/* THE TICKET */}
                <div className="w-full bg-[#Fdfbf7] text-slate-800 rounded-lg overflow-hidden shadow-2xl relative transform rotate-1 hover:rotate-0 transition-transform duration-500 group">
                    {/* Ticket Header */}
                    <div className="bg-christmas-red p-4 flex justify-between items-center relative overflow-hidden">
                        <div
                            className="absolute inset-0 opacity-25 pointer-events-none"
                            style={{
                                backgroundImage:
                                    "radial-gradient(rgba(255,255,255,0.6) 1px, transparent 1px)",
                                backgroundSize: "12px 12px",
                            }}
                        ></div>
                        <span className="text-white/90 font-mono text-xs z-10">
                            票根编号 {ticketNumber}
                        </span>
                        <div className="flex gap-1 z-10">
                            <div className="w-2 h-2 rounded-full bg-christmas-gold"></div>
                            <div className="w-2 h-2 rounded-full bg-white"></div>
                        </div>
                    </div>

                    {/* Main Body */}
                    <div className="p-6 relative">
                        <div className="flex justify-between items-start mb-6 gap-4">
                            <div className="min-w-0">
                                <h3 className="text-2xl font-serif font-bold text-gray-900 leading-none mb-1">
                                    Secret
                                    <br />
                                    Santa
                                </h3>
                                <p className="text-[10px] text-gray-500 uppercase tracking-widest mt-2 truncate max-w-[150px]">
                                    {ticket.activityName}
                                </p>
                            </div>

                            {/* 本地圣诞邮戳徽章（替代假二维码） */}
                            <div className="relative shrink-0 -rotate-6">
                                <div className="w-16 h-16 rounded-full border-[3px] border-double border-slate-800/80 bg-amber-50 flex items-center justify-center relative">
                                    <div className="absolute inset-1 rounded-full border border-slate-800/30"></div>
                                    <Gift className="w-7 h-7 text-christmas-red" />
                                    <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 bg-amber-50 px-1 text-[7px] font-bold tracking-widest text-slate-700">
                                        XMAS
                                    </span>
                                </div>
                                <Snowflake className="absolute -top-1 -right-1 w-3.5 h-3.5 text-slate-500" />
                            </div>
                        </div>

                        {/* User Key */}
                        <div className="bg-slate-100 p-3 rounded border border-slate-200">
                            <p className="text-[10px] text-slate-400 uppercase mb-1">
                                你的参与密钥
                            </p>
                            <div className="flex justify-between items-center gap-2">
                                <code className="text-sm font-mono font-bold text-christmas-red tracking-wider truncate flex-1 block">
                                    {participantKeyDisplay}
                                </code>
                                <button
                                    type="button"
                                    onClick={handleCopy}
                                    aria-label="复制参与密钥"
                                    className="shrink-0 p-1 hover:bg-slate-200 rounded transition-colors"
                                >
                                    {copied ? (
                                        <Check className="w-4 h-4 text-green-500" />
                                    ) : (
                                        <Copy className="w-4 h-4 text-slate-400 hover:text-christmas-red" />
                                    )}
                                </button>
                            </div>
                        </div>

                        <p className="mt-3 flex items-start gap-1.5 text-[10px] leading-relaxed text-slate-500">
                            <ShieldCheck className="w-3.5 h-3.5 shrink-0 mt-px" />
                            凭证已暂存于本机浏览器。换设备、清理缓存或使用无痕模式时，请务必提前保存上方 Key。
                        </p>

                        {/* Rip Line */}
                        <div className="my-6 border-b-2 border-dashed border-slate-300 relative">
                            <div className="absolute -left-[34px] -top-2.5 w-5 h-5 bg-[#0F281E] rounded-full"></div>
                            <div className="absolute -right-[34px] -top-2.5 w-5 h-5 bg-[#0F281E] rounded-full"></div>
                        </div>

                        {/* Ticket Footer */}
                        <div className="flex justify-between items-end">
                            <div className="min-w-0">
                                <div className="text-[10px] text-slate-400 uppercase">
                                    昵称
                                </div>
                                <div className="font-bold text-sm truncate max-w-[100px]">
                                    {ticket.nickname}
                                </div>
                            </div>
                            <div>
                                <div className="text-[10px] text-slate-400 uppercase text-right">
                                    状态
                                </div>
                                <div className="font-bold text-sm text-right text-green-600 flex items-center justify-end gap-1">
                                    等待中{" "}
                                    <span className="block w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse"></span>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Bottom Edge */}
                    <div className="h-2 bg-linear-to-r from-christmas-red to-[#0F281E]"></div>
                </div>

                {/* Action Buttons */}
                <div className="w-full mt-8 space-y-3 pb-8">
                    <Link
                        href="/reveal/view"
                        className="w-full bg-christmas-gold hover:bg-amber-400 text-slate-900 font-bold py-4 rounded-xl shadow-lg flex items-center justify-center gap-2 transition-colors"
                    >
                        查看活动状态 / 修改资料
                        <ArrowRight className="w-4 h-4" />
                    </Link>
                    <button
                        type="button"
                        className="w-full glass-panel bg-white/10 hover:bg-white/20 text-white py-3 rounded-xl flex items-center justify-center gap-2 text-sm font-medium transition-colors"
                        onClick={() => window.print()}
                    >
                        <Printer className="w-4 h-4" />
                        保存 / 打印票根
                    </button>
                    <Link
                        href="/"
                        className="block w-full text-white/40 text-xs hover:text-white/60 py-2 text-center transition-colors"
                    >
                        返回首页
                    </Link>
                </div>
            </div>
        </div>
    );
}

export default function TicketPage() {
    return (
        <div className="min-h-screen bg-christmas-dark flex items-center justify-center p-8 bg-[radial-gradient(circle_at_50%_10%,#1a4d33_0%,#051610_100%)]">
            <Suspense
                fallback={
                    <div className="text-white flex items-center gap-2">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Loading ticket...
                    </div>
                }
            >
                <TicketContent />
            </Suspense>
        </div>
    );
}
