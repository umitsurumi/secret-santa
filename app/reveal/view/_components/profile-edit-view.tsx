import { Loader2, Save } from "lucide-react";
import { ProfileField } from "./profile-field";
import { TopBar } from "./top-bar";
import type { ProfileFormState } from "./types";

interface ProfileEditViewProps {
    form: ProfileFormState;
    isSaving: boolean;
    onChange: (field: keyof ProfileFormState, value: string) => void;
    onSave: () => void;
    onClose: () => void;
}

export function ProfileEditView({
    form,
    isSaving,
    onChange,
    onSave,
    onClose,
}: ProfileEditViewProps) {
    return (
        <main className="min-h-screen bg-festive-gradient p-6">
            <div className="mx-auto w-full max-w-md">
                <TopBar />
                <div className="glass-panel rounded-2xl p-6">
                    <div className="mb-6 flex items-center justify-between">
                        <h1 className="font-serif text-2xl font-bold text-white">
                            修改我的资料
                        </h1>
                        <button
                            type="button"
                            onClick={onClose}
                            className="rounded-lg p-1.5 text-white/50 transition-colors hover:bg-white/10 hover:text-white"
                            aria-label="关闭编辑"
                        >
                            ✕
                        </button>
                    </div>

                    <div className="space-y-4">
                        <ProfileField
                            label="昵称"
                            value={form.nickname}
                            onChange={(nickname) => onChange("nickname", nickname)}
                            required
                        />
                        <ProfileField
                            label="社交账号"
                            value={form.socialAccount}
                            onChange={(socialAccount) =>
                                onChange("socialAccount", socialAccount)
                            }
                            placeholder="微信号 / 手机号，方便对方联系你"
                        />
                        <ProfileField
                            label="收件人姓名"
                            value={form.realName}
                            onChange={(realName) => onChange("realName", realName)}
                            required
                        />
                        <ProfileField
                            label="手机号"
                            value={form.phone}
                            onChange={(phone) => onChange("phone", phone)}
                            required
                        />
                        <ProfileField
                            label="收货地址"
                            value={form.address}
                            onChange={(address) => onChange("address", address)}
                            required
                            textarea
                        />
                        <ProfileField
                            label="给送礼人的愿望清单"
                            value={form.noteToSanta}
                            onChange={(noteToSanta) =>
                                onChange("noteToSanta", noteToSanta)
                            }
                            required
                            textarea
                        />
                        <ProfileField
                            label="给收礼人的祝福语"
                            value={form.noteToTarget}
                            onChange={(noteToTarget) =>
                                onChange("noteToTarget", noteToTarget)
                            }
                            placeholder="可先留空，抽选知道送给谁后再写"
                            textarea
                        />
                    </div>

                    <button
                        type="button"
                        onClick={onSave}
                        disabled={isSaving}
                        className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-christmas-gold py-3 font-bold text-christmas-red transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                        {isSaving ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                            <Save className="h-4 w-4" />
                        )}
                        保存资料
                    </button>
                </div>
            </div>
        </main>
    );
}
