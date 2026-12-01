import Link from "next/link";
import { Key, Loader2, ShieldAlert } from "lucide-react";

interface AdminKeyGateProps {
    keyInput: string;
    isVerifyingKey: boolean;
    onKeyInputChange: (value: string) => void;
    onSubmit: (event: React.FormEvent) => void;
}

export function AdminKeyGate({
    keyInput,
    isVerifyingKey,
    onKeyInputChange,
    onSubmit,
}: AdminKeyGateProps) {
    return (
        <main className="flex min-h-screen items-center justify-center bg-gray-900 p-6">
            <div className="glass-panel w-full max-w-md rounded-2xl p-8">
                <div className="mb-6 text-center">
                    <ShieldAlert className="mx-auto mb-4 h-14 w-14 text-red-400" />
                    <h2 className="text-xl font-bold text-white">
                        需要管理员权限
                    </h2>
                    <p className="mt-2 text-sm text-white/50">
                        请输入 Admin Key 以管理此活动
                    </p>
                </div>
                <form onSubmit={onSubmit} className="space-y-4">
                    <input
                        type="text"
                        value={keyInput}
                        onChange={(event) =>
                            onKeyInputChange(event.target.value)
                        }
                        placeholder="adm_..."
                        autoComplete="off"
                        autoCapitalize="off"
                        spellCheck={false}
                        autoFocus
                        className="w-full rounded-lg border border-white/10 bg-black/30 p-3 text-white outline-none focus:border-christmas-gold"
                    />
                    <button
                        type="submit"
                        disabled={isVerifyingKey}
                        className="flex w-full items-center justify-center gap-2 rounded-lg bg-christmas-gold py-3 font-bold text-christmas-red transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                        {isVerifyingKey ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                            <Key className="h-4 w-4" />
                        )}
                        进入管理后台
                    </button>
                    <Link
                        href="/host"
                        className="block text-center text-xs text-white/40 transition-colors hover:text-white/70"
                    >
                        返回房主入口
                    </Link>
                </form>
            </div>
        </main>
    );
}
