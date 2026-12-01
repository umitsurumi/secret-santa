"use client";

import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
} from "react";
import { cn } from "@/lib/utils";

export type ToastType = "success" | "error" | "info";

export interface ToastApi {
    success: (message: string) => void;
    error: (message: string) => void;
    info: (message: string) => void;
    dismiss: (id: number) => void;
}

interface ToastItem {
    id: number;
    type: ToastType;
    message: string;
}

const ToastContext = createContext<ToastApi | null>(null);

const TOAST_DURATION_MS = 2800;
const MAX_VISIBLE_TOASTS = 3;

const TOAST_STYLES: Record<ToastType, { panel: string; dot: string }> = {
    success: {
        panel: "border-emerald-400/40 bg-emerald-950/70",
        dot: "bg-emerald-400",
    },
    error: {
        panel: "border-red-400/50 bg-red-950/70",
        dot: "bg-red-400",
    },
    info: {
        panel: "border-christmas-gold/40 bg-slate-900/80",
        dot: "bg-christmas-gold",
    },
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
    const [toasts, setToasts] = useState<ToastItem[]>([]);
    const nextIdRef = useRef(0);
    const timersRef = useRef(
        new Map<number, ReturnType<typeof setTimeout>>()
    );

    const dismiss = useCallback((id: number) => {
        const timer = timersRef.current.get(id);
        if (timer) {
            clearTimeout(timer);
            timersRef.current.delete(id);
        }
        setToasts((current) => current.filter((toast) => toast.id !== id));
    }, []);

    const push = useCallback(
        (type: ToastType, message: string) => {
            const id = nextIdRef.current++;
            setToasts((current) =>
                [...current, { id, type, message }].slice(-MAX_VISIBLE_TOASTS)
            );
            const timer = setTimeout(() => {
                timersRef.current.delete(id);
                dismiss(id);
            }, TOAST_DURATION_MS);
            timersRef.current.set(id, timer);
        },
        [dismiss]
    );

    useEffect(() => {
        const timers = timersRef.current;
        return () => {
            timers.forEach((timer) => clearTimeout(timer));
            timers.clear();
        };
    }, []);

    const api = useMemo<ToastApi>(
        () => ({
            success: (message: string) => push("success", message),
            error: (message: string) => push("error", message),
            info: (message: string) => push("info", message),
            dismiss,
        }),
        [push, dismiss]
    );

    return (
        <ToastContext.Provider value={api}>
            {children}
            <div
                className="pointer-events-none fixed inset-x-0 bottom-6 z-[60] flex flex-col items-center gap-2 px-4 sm:bottom-8"
                role="region"
                aria-label="通知"
            >
                {toasts.map((toast) => (
                    <button
                        key={toast.id}
                        type="button"
                        role={toast.type === "error" ? "alert" : "status"}
                        aria-live={
                            toast.type === "error" ? "assertive" : "polite"
                        }
                        onClick={() => dismiss(toast.id)}
                        className={cn(
                            "glass-panel pointer-events-auto flex w-full max-w-sm items-start gap-2.5 rounded-xl px-4 py-3 text-left text-sm text-white shadow-xl transition-opacity hover:opacity-90",
                            TOAST_STYLES[toast.type].panel
                        )}
                    >
                        <span
                            className={cn(
                                "mt-1.5 h-2 w-2 shrink-0 rounded-full",
                                TOAST_STYLES[toast.type].dot
                            )}
                            aria-hidden="true"
                        />
                        <span className="leading-relaxed">{toast.message}</span>
                    </button>
                ))}
            </div>
        </ToastContext.Provider>
    );
}

export function useToast(): ToastApi {
    const context = useContext(ToastContext);

    if (!context) {
        throw new Error("useToast 必须在 <ToastProvider> 内使用");
    }

    return context;
}
