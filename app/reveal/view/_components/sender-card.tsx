import { Quote } from "lucide-react";
import { DEFAULT_SENDER_NOTE, LOCKED_TEXT } from "./constants";
import type { RevealData } from "./types";

interface SenderCardProps {
    sender: NonNullable<RevealData["sender"]>;
    scrubbed: boolean;
}

export function SenderCard({ sender, scrubbed }: SenderCardProps) {
    return (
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
                        {sender.nickname}
                    </p>
                    {scrubbed ? (
                        <p className="mt-1 text-sm text-amber-700">
                            {LOCKED_TEXT}
                        </p>
                    ) : (
                        sender.socialAccount && (
                            <p className="mt-1 text-sm text-slate-500">
                                {sender.socialAccount}
                            </p>
                        )
                    )}
                </div>
            </div>

            <div className="relative mt-8">
                <Quote className="absolute -left-2 -top-4 h-8 w-8 text-slate-200" />
                <div className="relative z-10 rounded-xl border border-slate-200/60 bg-white/70 p-6 backdrop-blur-sm">
                    <p className="whitespace-pre-wrap font-serif text-base italic leading-relaxed text-slate-700">
                        {sender.noteToTarget || DEFAULT_SENDER_NOTE}
                    </p>
                </div>
            </div>

            <p className="mt-6 text-center text-[11px] text-slate-400">
                这份祝福会一直保留作纪念
            </p>
        </aside>
    );
}
