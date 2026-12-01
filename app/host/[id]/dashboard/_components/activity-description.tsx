import { Edit, Loader2, Save, X } from "lucide-react";
import type { Activity } from "./types";

interface ActivityDescriptionProps {
    activity: Activity;
    canEditActivity: boolean;
    isEditingDescription: boolean;
    editedDescription: string;
    isUpdatingDescription: boolean;
    onToggleEditing: () => void;
    onDescriptionChange: (value: string) => void;
    onSave: () => void;
    onCancel: () => void;
}

export function ActivityDescription({
    activity,
    canEditActivity,
    isEditingDescription,
    editedDescription,
    isUpdatingDescription,
    onToggleEditing,
    onDescriptionChange,
    onSave,
    onCancel,
}: ActivityDescriptionProps) {
    return (
        <div className="border-b border-white/10 bg-[#1E293B]/30 px-4 py-3">
            <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                    <div className="mb-1 flex items-center gap-2">
                        <span className="text-xs uppercase tracking-wider text-white/60">
                            活动备注
                        </span>
                        {canEditActivity && (
                            <button
                                type="button"
                                onClick={onToggleEditing}
                                title="编辑备注"
                                aria-label="编辑备注"
                                className="rounded p-1 text-white/40 transition-colors hover:bg-white/10 hover:text-white"
                            >
                                {isEditingDescription ? (
                                    <X className="h-3 w-3" />
                                ) : (
                                    <Edit className="h-3 w-3" />
                                )}
                            </button>
                        )}
                    </div>
                    {isEditingDescription && canEditActivity ? (
                        <div className="space-y-2">
                            <textarea
                                value={editedDescription}
                                onChange={(event) =>
                                    onDescriptionChange(event.target.value)
                                }
                                rows={3}
                                placeholder="输入活动备注..."
                                className="glass-input w-full resize-none rounded p-2 text-sm"
                            />
                            <div className="flex gap-2">
                                <button
                                    type="button"
                                    onClick={onSave}
                                    disabled={isUpdatingDescription}
                                    className="inline-flex items-center gap-1 rounded bg-christmas-gold px-3 py-1 text-xs font-bold text-christmas-red disabled:opacity-60"
                                >
                                    {isUpdatingDescription ? (
                                        <Loader2 className="h-3 w-3 animate-spin" />
                                    ) : (
                                        <Save className="h-3 w-3" />
                                    )}
                                    保存
                                </button>
                                <button
                                    type="button"
                                    onClick={onCancel}
                                    className="rounded bg-white/10 px-3 py-1 text-xs text-white"
                                >
                                    取消
                                </button>
                            </div>
                        </div>
                    ) : (
                        <p className="whitespace-pre-wrap text-sm text-white/80">
                            {activity.description || "暂无备注"}
                        </p>
                    )}
                </div>
            </div>
        </div>
    );
}
