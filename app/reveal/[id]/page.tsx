"use client";

import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { setActiveParticipantKey } from "@/lib/local-vault";
import { normalizeKey } from "@/lib/utils";

/**
 * 旧链接 / 旧书签的一次性兼容中转页。
 * 读取地址栏中的 Participant Key 并写入本机，然后立即跳转到干净路径，
 * 避免敏感 Key 长时间停留在地址栏与历史记录中。
 */
export default function RevealCompatibilityPage() {
    const params = useParams<{ id: string }>();
    const router = useRouter();

    useEffect(() => {
        const rawId = typeof params.id === "string" ? params.id : "";
        const key = normalizeKey(rawId);

        if (key) {
            setActiveParticipantKey(key);
            router.replace("/reveal/view");
        } else {
            router.replace("/reveal");
        }
    }, [params.id, router]);

    return (
        <main className="min-h-screen bg-festive-gradient flex flex-col items-center justify-center gap-4 p-6 text-center">
            <Loader2 className="h-10 w-10 animate-spin text-christmas-gold" />
            <p className="text-sm text-white/60">正在安全跳转…</p>
            <p className="text-xs text-white/30">
                你的密钥不会保留在地址栏中。
            </p>
        </main>
    );
}
