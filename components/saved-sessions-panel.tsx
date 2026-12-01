"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronRight, Crown, Ticket, X } from "lucide-react";
import { useToast } from "@/components/ui/toast";
import {
    listHostSessions,
    listParticipantSessions,
    removeHostSession,
    removeParticipantSession,
    setActiveParticipantKey,
    type HostSession,
    type ParticipantSession,
} from "@/lib/local-vault";

/**
 * 首页「本机快捷入口」：读取本机保存的房主活动与玩家票根。
 * 移除操作只清理 localStorage，不触碰服务端数据。
 */
export function SavedSessionsPanel() {
    const router = useRouter();
    const toast = useToast();
    const [hosts, setHosts] = useState<HostSession[]>([]);
    const [participants, setParticipants] = useState<ParticipantSession[]>([]);
    const [hydrated, setHydrated] = useState(false);

    useEffect(() => {
        setHosts(listHostSessions());
        setParticipants(listParticipantSessions());
        setHydrated(true);
    }, []);

    const handleRemoveHost = (host: HostSession) => {
        removeHostSession(host.activityId);
        setHosts((current) =>
            current.filter((item) => item.activityId !== host.activityId)
        );
        toast.success(`已从本机移除「${host.activityName}」`);
    };

    const handleRemoveParticipant = (participant: ParticipantSession) => {
        removeParticipantSession(participant.participantKey);
        setParticipants((current) =>
            current.filter(
                (item) => item.participantKey !== participant.participantKey
            )
        );
        toast.success(`已从本机移除「${participant.activityName}」票根`);
    };

    const handleOpenParticipant = (participant: ParticipantSession) => {
        setActiveParticipantKey(participant.participantKey);
        router.push("/reveal/view");
    };

    // 首次渲染（SSR / 水合前）不展示，避免与 localStorage 内容不一致
    if (!hydrated || (hosts.length === 0 && participants.length === 0)) {
        return null;
    }

    return (
        <section className="glass-panel rounded-2xl border-white/10 p-4">
            <div className="mb-3 flex items-center justify-between">
                <h2 className="text-xs font-medium tracking-wider text-white/70">
                    本机快捷入口
                </h2>
                <span className="text-[10px] text-white/40">
                    仅保存在当前浏览器
                </span>
            </div>

            <div className="space-y-2">
                {hosts.map((host) => (
                    <div
                        key={`host-${host.activityId}`}
                        className="flex items-stretch gap-1.5"
                    >
                        <button
                            type="button"
                            onClick={() =>
                                router.push(
                                    `/host/${host.activityId}/dashboard`
                                )
                            }
                            className="flex min-w-0 flex-1 items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-left transition-colors hover:bg-white/10"
                        >
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-christmas-gold/15">
                                <Crown className="h-4 w-4 text-christmas-gold" />
                            </span>
                            <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm text-white/90">
                                    {host.activityName}
                                </span>
                                <span className="block text-[10px] text-white/40">
                                    房主 · 进入管理后台
                                </span>
                            </span>
                            <ChevronRight className="h-4 w-4 shrink-0 text-white/30" />
                        </button>
                        <button
                            type="button"
                            aria-label={`从本机移除 ${host.activityName}`}
                            onClick={() => handleRemoveHost(host)}
                            className="flex w-9 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-white/40 transition-colors hover:bg-white/10 hover:text-white/70"
                        >
                            <X className="h-3.5 w-3.5" />
                        </button>
                    </div>
                ))}

                {participants.map((participant) => (
                    <div
                        key={`participant-${participant.participantKey}`}
                        className="flex items-stretch gap-1.5"
                    >
                        <button
                            type="button"
                            onClick={() => handleOpenParticipant(participant)}
                            className="flex min-w-0 flex-1 items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-left transition-colors hover:bg-white/10"
                        >
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10">
                                <Ticket className="h-4 w-4 text-white/70" />
                            </span>
                            <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm text-white/90">
                                    {participant.activityName}
                                </span>
                                <span className="block truncate text-[10px] text-white/40">
                                    玩家 · {participant.nickname} · 查看抽选结果
                                </span>
                            </span>
                            <ChevronRight className="h-4 w-4 shrink-0 text-white/30" />
                        </button>
                        <button
                            type="button"
                            aria-label={`从本机移除 ${participant.activityName} 票根`}
                            onClick={() =>
                                handleRemoveParticipant(participant)
                            }
                            className="flex w-9 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-white/40 transition-colors hover:bg-white/10 hover:text-white/70"
                        >
                            <X className="h-3.5 w-3.5" />
                        </button>
                    </div>
                ))}
            </div>
        </section>
    );
}
