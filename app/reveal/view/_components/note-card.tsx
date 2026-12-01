import { Loader2, Quote, Save } from "lucide-react";

interface NoteCardProps {
    noteToTarget: string | null;
    canEditNote: boolean;
    scrubbed: boolean;
    noteDraft: string;
    isSavingNote: boolean;
    onNoteChange: (value: string) => void;
    onSaveNote: () => void;
}

export function NoteCard({
    noteToTarget,
    canEditNote,
    scrubbed,
    noteDraft,
    isSavingNote,
    onNoteChange,
    onSaveNote,
}: NoteCardProps) {
    return (
        <div className="rounded-2xl border border-white/5 bg-[#2C2C2E] p-5">
            <div className="mb-3 flex items-center gap-2">
                <Quote className="h-4 w-4 text-christmas-gold" />
                <p className="text-sm font-medium text-white/80">
                    写给 TA 的圣诞祝福
                </p>
                {!canEditNote && (
                    <span className="ml-auto text-[10px] uppercase tracking-wider text-white/30">
                        只读
                    </span>
                )}
            </div>

            {canEditNote ? (
                <>
                    <textarea
                        value={noteDraft}
                        onChange={(event) => onNoteChange(event.target.value)}
                        rows={4}
                        maxLength={1000}
                        placeholder="写下你想对收礼人说的圣诞祝福…"
                        className="glass-input w-full resize-none rounded-xl p-3 text-sm"
                    />
                    <div className="mt-2 flex items-center justify-between">
                        <span className="text-[10px] text-white/30">
                            {noteDraft.length}/1000
                        </span>
                        <button
                            type="button"
                            onClick={onSaveNote}
                            disabled={isSavingNote}
                            className="inline-flex items-center gap-2 rounded-lg bg-christmas-gold px-4 py-2 text-xs font-bold text-christmas-red transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                            {isSavingNote ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                                <Save className="h-3.5 w-3.5" />
                            )}
                            保存祝福
                        </button>
                    </div>
                </>
            ) : (
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-white/75">
                    {noteToTarget || "你还没有留下祝福。"}
                </p>
            )}
            {!canEditNote && !scrubbed && (
                <p className="mt-3 text-[11px] text-white/30">
                    送礼人已公开，祝福内容已锁定。
                </p>
            )}
        </div>
    );
}
