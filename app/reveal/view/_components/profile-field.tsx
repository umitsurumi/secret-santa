interface ProfileFieldProps {
    label: string;
    value: string;
    onChange: (value: string) => void;
    required?: boolean;
    textarea?: boolean;
    placeholder?: string;
}

export function ProfileField({
    label,
    value,
    onChange,
    required = false,
    textarea = false,
    placeholder,
}: ProfileFieldProps) {
    return (
        <label className="block">
            <span className="mb-1 block text-xs font-medium text-white/60">
                {label}
                <span className="ml-1 text-[10px] text-white/30">
                    {required ? "必填" : "选填"}
                </span>
            </span>
            {textarea ? (
                <textarea
                    value={value}
                    onChange={(event) => onChange(event.target.value)}
                    rows={3}
                    placeholder={placeholder}
                    className="glass-input w-full resize-none rounded-lg p-2.5 text-sm"
                />
            ) : (
                <input
                    value={value}
                    onChange={(event) => onChange(event.target.value)}
                    placeholder={placeholder}
                    className="glass-input w-full rounded-lg p-2.5 text-sm"
                />
            )}
        </label>
    );
}
