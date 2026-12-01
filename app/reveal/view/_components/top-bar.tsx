import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export function TopBar() {
    return (
        <div className="mb-6 flex items-center justify-between">
            <Link
                href="/"
                className="glass-panel flex items-center gap-2 rounded-full px-4 py-2 text-sm text-white/80 transition-colors hover:bg-white/10"
            >
                <ArrowLeft className="h-4 w-4" />
                返回首页
            </Link>
            <Link
                href="/reveal"
                className="text-xs text-white/50 underline-offset-4 transition-colors hover:text-white hover:underline"
            >
                切换票根
            </Link>
        </div>
    );
}
