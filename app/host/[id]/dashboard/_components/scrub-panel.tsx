import { Lock, ShieldAlert } from "lucide-react";

interface ScrubPanelProps {
    onScrub: () => void;
}

export function ScrubPanel({ onScrub }: ScrubPanelProps) {
    return (
        <div className="mt-6 rounded-xl border border-red-500/30 bg-red-500/5 p-4">
            <div className="flex items-start gap-3">
                <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-300" />
                <div>
                    <p className="text-sm font-medium text-red-200">
                        清除敏感信息（结束活动）
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-white/50">
                        将物理清空所有参与者的姓名、手机号、收货地址与社交账号，仅保留昵称、愿望、祝福与打卡时间。
                    </p>
                    <button
                        type="button"
                        onClick={onScrub}
                        className="mt-3 inline-flex items-center gap-2 rounded-lg border border-red-400/40 bg-red-500/10 px-3 py-2 text-xs font-medium text-red-200 transition-colors hover:bg-red-500/20"
                    >
                        <Lock className="h-3.5 w-3.5" />
                        清除敏感信息
                    </button>
                </div>
            </div>
        </div>
    );
}
