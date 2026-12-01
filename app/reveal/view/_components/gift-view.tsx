import { CheckinCards } from "./checkin-cards";
import { NoteCard } from "./note-card";
import { SenderCard } from "./sender-card";
import { TargetCard } from "./target-card";
import { STATUS_LABELS } from "./constants";
import { TopBar } from "./top-bar";
import type { CheckinType, RevealData } from "./types";

interface GiftViewProps {
    data: RevealData;
    scrubbed: boolean;
    noteDraft: string;
    isSavingNote: boolean;
    checkinBusy: CheckinType | null;
    onNoteChange: (value: string) => void;
    onSaveNote: () => void;
    onCheckin: (type: CheckinType) => void;
    onCopyAddress: () => void;
}

export function GiftView({
    data,
    scrubbed,
    noteDraft,
    isSavingNote,
    checkinBusy,
    onNoteChange,
    onSaveNote,
    onCheckin,
    onCopyAddress,
}: GiftViewProps) {
    const { activity, participant, target, sender } = data;
    const status = activity.status;
    const canEditNote = status === "MATCHED" && !scrubbed;
    const canCheckin = !scrubbed && status !== "OPEN";
    const incomingSentAt = data.incomingGift?.sentAt ?? null;

    return (
        <main className="min-h-screen bg-[#0F172A] px-0 py-0 md:px-6 md:py-8">
            <div className="mx-auto w-full max-w-5xl">
                <div className="px-6 pt-6 md:px-0 md:pt-0">
                    <TopBar />
                </div>

                {scrubbed && (
                    <div className="mx-6 mb-4 rounded-2xl border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-100 md:mx-0">
                        🔒 本活动敏感信息已安全清除，当前为祝福纪念模式
                    </div>
                )}

                <div className="overflow-hidden rounded-none border border-white/10 bg-[#1C1C1E] shadow-2xl md:rounded-3xl">
                    <div className="relative h-40 w-full shrink-0 bg-[#8E001C] md:h-52">
                        <div className="absolute inset-0 overflow-hidden">
                            <div className="absolute -right-10 -top-10 h-64 w-64 rounded-full bg-white/10 blur-3xl" />
                            <div className="absolute bottom-0 left-0 h-64 w-64 rounded-full bg-black/20 blur-3xl" />
                        </div>
                        <div className="absolute -bottom-10 left-6 z-20 md:left-10">
                            <div className="flex h-24 w-24 items-center justify-center rounded-2xl border-4 border-[#1C1C1E] bg-linear-to-br from-[#D4AF37] to-yellow-600 shadow-xl md:h-32 md:w-32">
                                <span className="select-none text-4xl md:text-5xl">
                                    🎁
                                </span>
                            </div>
                        </div>
                        <div className="absolute right-6 top-6 z-20 text-right md:right-10 md:top-8">
                            <p className="text-xs uppercase tracking-widest text-white/50">
                                {STATUS_LABELS[status]}
                            </p>
                            <p className="font-serif text-lg font-bold text-white">
                                {activity.name}
                            </p>
                            {activity.description && (
                                <p className="mt-1 max-w-[220px] whitespace-pre-wrap text-xs text-white/60">
                                    {activity.description}
                                </p>
                            )}
                        </div>
                    </div>

                    <div className="grid gap-8 p-6 pt-16 md:p-10 md:pt-10 lg:grid-cols-2">
                        <section className="space-y-6">
                            <TargetCard
                                target={target}
                                scrubbed={scrubbed}
                                onCopyAddress={onCopyAddress}
                            />

                            <CheckinCards
                                sentAt={participant.sentAt}
                                receivedAt={participant.receivedAt}
                                incomingSentAt={incomingSentAt}
                                canCheckin={canCheckin}
                                checkinBusy={checkinBusy}
                                onCheckin={onCheckin}
                            />

                            <NoteCard
                                noteToTarget={participant.noteToTarget}
                                canEditNote={canEditNote}
                                scrubbed={scrubbed}
                                noteDraft={noteDraft}
                                isSavingNote={isSavingNote}
                                onNoteChange={onNoteChange}
                                onSaveNote={onSaveNote}
                            />
                        </section>

                        {status === "REVEALED" && sender && (
                            <SenderCard sender={sender} scrubbed={scrubbed} />
                        )}
                    </div>

                    <div className="px-6 pb-10 text-center md:px-10">
                        <p className="text-xs uppercase tracking-widest text-white/20">
                            Made with ❤️ for Secret Santa
                        </p>
                    </div>
                </div>
            </div>
        </main>
    );
}
