import { TopBar } from "./top-bar";
import { STATUS_LABELS } from "./constants";
import type { ActivityStatus, RevealData } from "./types";

interface EnvelopeViewProps {
    activity: RevealData["activity"];
    scrubbed: boolean;
    status: ActivityStatus;
    onOpen: () => void;
}

export function EnvelopeView({
    activity,
    scrubbed,
    status,
    onOpen,
}: EnvelopeViewProps) {
    return (
        <main className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-festive-gradient p-6">
            <div className="pointer-events-none absolute inset-0 opacity-40">
                <div className="absolute -left-16 top-10 h-64 w-64 rounded-full bg-christmas-gold/20 blur-3xl" />
                <div className="absolute -right-10 bottom-0 h-64 w-64 rounded-full bg-emerald-500/20 blur-3xl" />
            </div>

            <div className="relative z-10 w-full max-w-md">
                <TopBar />

                {scrubbed && (
                    <div className="mb-4 rounded-2xl border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-center text-sm text-amber-100">
                        🔒 敏感信息已清除，当前为祝福纪念模式
                    </div>
                )}

                <div className="flex flex-col items-center text-center">
                    <p className="mb-1 text-xs uppercase tracking-[0.3em] text-white/40">
                        {activity.name}
                    </p>
                    <h1 className="font-serif text-3xl font-bold text-white drop-shadow-lg">
                        匹配已就绪
                    </h1>
                    <p className="mt-2 text-sm italic text-white/60">
                        你的送礼对象已选定。
                    </p>

                    <button
                        type="button"
                        onClick={onOpen}
                        className="group relative mt-10 w-full max-w-[320px] cursor-pointer"
                        aria-label="打开信封查看匹配结果"
                    >
                        <div className="relative flex aspect-4/3 items-center justify-center overflow-hidden rounded-xl border border-white/20 bg-linear-to-br from-[#f7e7c1] via-[#f4e4bc] to-[#e8d3a1] shadow-2xl transition-transform duration-500 group-hover:-translate-y-2 group-hover:scale-[1.03]">
                            <div
                                className="absolute inset-0 opacity-40"
                                style={{
                                    backgroundImage:
                                        "repeating-linear-gradient(45deg, rgba(142,0,28,0.06) 0 2px, transparent 2px 7px)",
                                }}
                            />
                            <div
                                className="absolute left-0 top-0 z-10 h-1/2 w-full bg-black/5"
                                style={{
                                    clipPath:
                                        "polygon(0 0, 100% 0, 50% 100%)",
                                }}
                            />
                            <div className="relative z-20 flex h-16 w-16 items-center justify-center rounded-full border-4 border-[#8E001C]/20 bg-linear-to-br from-[#ff4d4d] to-[#8E001C] shadow-lg transition-all group-hover:shadow-[0_0_20px_rgba(212,175,55,0.5)]">
                                <span className="font-serif text-xl font-bold text-white/90 drop-shadow-md">
                                    S
                                </span>
                            </div>
                            <span className="absolute bottom-6 font-serif text-sm font-bold uppercase tracking-widest text-[#8E001C]/60">
                                点击打开
                            </span>
                        </div>
                    </button>

                    <div className="mt-10 space-y-2">
                        <p className="text-xs uppercase tracking-wider text-white/30">
                            活动状态：{STATUS_LABELS[status]}
                        </p>
                        <div className="mx-auto h-8 w-px bg-linear-to-b from-white/20 to-transparent" />
                    </div>
                </div>
            </div>
        </main>
    );
}
