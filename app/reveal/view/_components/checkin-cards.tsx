import { Check, Gift, Loader2, Send } from "lucide-react";
import { formatDateTime } from "@/lib/utils";
import type { CheckinType } from "./types";

interface CheckinCardsProps {
    sentAt: string | null;
    receivedAt: string | null;
    incomingSentAt: string | null;
    canCheckin: boolean;
    checkinBusy: CheckinType | null;
    onCheckin: (type: CheckinType) => void;
}

export function CheckinCards({
    sentAt,
    receivedAt,
    incomingSentAt,
    canCheckin,
    checkinBusy,
    onCheckin,
}: CheckinCardsProps) {
    return (
        <>
            <div className="rounded-2xl border border-white/5 bg-[#2C2C2E] p-5">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <p className="text-sm font-medium text-white/80">
                            我的寄出状态
                        </p>
                        <p className="mt-1 text-xs text-white/45">
                            {sentAt
                                ? `已寄出 · ${formatDateTime(new Date(sentAt))}`
                                : "还未标记寄出"}
                        </p>
                    </div>
                    {canCheckin ? (
                        <button
                            type="button"
                            onClick={() => onCheckin("sent")}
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
                            {sentAt ? "已寄出（点击撤销）" : "我已寄出礼物"}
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
                                {formatDateTime(new Date(receivedAt))} 标记收到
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
                            {incomingSentAt ? "已寄出 🎁" : "准备中"}
                        </span>
                        {canCheckin ? (
                            <button
                                type="button"
                                onClick={() => onCheckin("received")}
                                disabled={checkinBusy !== null}
                                className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                                    receivedAt
                                        ? "border border-emerald-400/30 bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/20"
                                        : "bg-white/10 text-white hover:bg-white/20"
                                }`}
                            >
                                {checkinBusy === "received" ? (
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
                                {receivedAt ? "已收到 ✅" : "未收到"}
                            </span>
                        )}
                    </div>
                </div>
            </div>
        </>
    );
}
