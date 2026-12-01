import { Copy, Gift, MapPin, Phone, UserRound } from "lucide-react";
import { LOCKED_TEXT } from "./constants";
import type { RevealData } from "./types";

interface TargetCardProps {
    target: RevealData["target"];
    scrubbed: boolean;
    onCopyAddress: () => void;
}

export function TargetCard({
    target,
    scrubbed,
    onCopyAddress,
}: TargetCardProps) {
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
        <>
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
                            onClick={onCopyAddress}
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
                                            : field.value || "对方未填写"}
                                    </p>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>
        </>
    );
}
