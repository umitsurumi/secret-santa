"use client";

import { useEffect, useId, useState } from "react";
import { cn } from "@/lib/utils";

export type ConfirmModalVariant = "danger" | "gold";

export interface ConfirmModalProps {
    /** 是否展示弹窗 */
    open: boolean;
    title: string;
    /** 普通描述文案（支持 \n 换行）或自定义提示块 */
    description?: React.ReactNode;
    confirmLabel?: string;
    cancelLabel?: string;
    /** danger 为红色危险样式，gold 为品牌金色样式 */
    variant?: ConfirmModalVariant;
    /** 处理中：禁用确认/取消并阻止 ESC 与遮罩关闭 */
    loading?: boolean;
    /** 强二次确认：输入内容需与此文本精确匹配才能确认 */
    requireConfirmText?: string;
    confirmInputLabel?: string;
    confirmInputPlaceholder?: string;
    onConfirm: () => void;
    onCancel: () => void;
}

const CONFIRM_BUTTON_STYLES: Record<ConfirmModalVariant, string> = {
    danger:
        "bg-red-600/90 text-white hover:bg-red-500 border border-red-400/30",
    gold: "bg-christmas-gold/90 text-christmas-red font-bold hover:bg-christmas-gold border border-christmas-gold/40",
};

export function ConfirmModal({
    open,
    title,
    description,
    confirmLabel = "确认",
    cancelLabel = "取消",
    variant = "gold",
    loading = false,
    requireConfirmText,
    confirmInputLabel,
    confirmInputPlaceholder,
    onConfirm,
    onCancel,
}: ConfirmModalProps) {
    const [confirmText, setConfirmText] = useState("");
    const titleId = useId();
    const descriptionId = useId();
    const inputId = useId();

    useEffect(() => {
        if (open) {
            setConfirmText("");
        }
    }, [open, requireConfirmText]);

    useEffect(() => {
        if (!open) {
            return;
        }

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape" && !loading) {
                onCancel();
            }
        };

        document.addEventListener("keydown", handleKeyDown);
        return () => document.removeEventListener("keydown", handleKeyDown);
    }, [open, loading, onCancel]);

    useEffect(() => {
        if (!open) {
            return;
        }

        const originalOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => {
            document.body.style.overflow = originalOverflow;
        };
    }, [open]);

    if (!open) {
        return null;
    }

    const requiresText = Boolean(requireConfirmText);
    const canConfirm =
        !loading && (!requiresText || confirmText === requireConfirmText);

    return (
        <div
            className="fixed inset-0 z-[70] flex items-center justify-center p-4"
            onClick={(event) => {
                if (event.target === event.currentTarget && !loading) {
                    onCancel();
                }
            }}
        >
            <div
                className="absolute inset-0 bg-black/60 backdrop-blur-sm"
                aria-hidden="true"
                onClick={() => {
                    if (!loading) {
                        onCancel();
                    }
                }}
            />
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                aria-describedby={description ? descriptionId : undefined}
                className="glass-panel relative w-full max-w-md rounded-2xl border-white/20 p-6 shadow-2xl"
            >
                <h2
                    id={titleId}
                    className="font-serif text-xl font-bold text-white"
                >
                    {title}
                </h2>

                {description ? (
                    <div
                        id={descriptionId}
                        className="mt-3 whitespace-pre-line text-sm leading-relaxed text-white/75"
                    >
                        {description}
                    </div>
                ) : null}

                {requiresText ? (
                    <div className="mt-5 space-y-2">
                        <label
                            htmlFor={inputId}
                            className="block text-sm text-white/80"
                        >
                            {confirmInputLabel ??
                                `请输入「${requireConfirmText}」以确认`}
                        </label>
                        <input
                            id={inputId}
                            type="text"
                            value={confirmText}
                            onChange={(event) =>
                                setConfirmText(event.target.value)
                            }
                            placeholder={
                                confirmInputPlaceholder ?? requireConfirmText
                            }
                            autoComplete="off"
                            autoCapitalize="off"
                            spellCheck={false}
                            autoFocus
                            disabled={loading}
                            className="glass-input w-full rounded-xl px-3 py-2.5 text-sm"
                        />
                    </div>
                ) : null}

                <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                    <button
                        type="button"
                        onClick={onCancel}
                        disabled={loading}
                        className="rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-sm text-white/80 transition-colors hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        {cancelLabel}
                    </button>
                    <button
                        type="button"
                        onClick={onConfirm}
                        disabled={!canConfirm}
                        className={cn(
                            "rounded-xl px-4 py-2.5 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50",
                            CONFIRM_BUTTON_STYLES[variant]
                        )}
                    >
                        {loading ? "处理中…" : confirmLabel}
                    </button>
                </div>
            </div>
        </div>
    );
}
