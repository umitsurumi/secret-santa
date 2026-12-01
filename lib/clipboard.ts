/**
 * 统一剪贴板封装：
 * 1. 优先使用异步 Clipboard API（https / localhost 安全上下文可用）；
 * 2. 失败或不可用时降级为隐藏 textarea + execCommand("copy")；
 * 3. 任何异常都吞掉并返回 false，绝不抛出未捕获异常。
 */
export async function copyToClipboard(text: string): Promise<boolean> {
    if (
        typeof navigator !== "undefined" &&
        navigator.clipboard &&
        typeof navigator.clipboard.writeText === "function"
    ) {
        try {
            await navigator.clipboard.writeText(text);
            return true;
        } catch {
            // 非安全上下文、权限被拒或微信内置浏览器限制时走降级路径
        }
    }

    if (typeof document === "undefined" || !document.body) {
        return false;
    }

    let textarea: HTMLTextAreaElement | null = null;

    try {
        textarea = document.createElement("textarea");
        textarea.value = text;
        textarea.setAttribute("readonly", "");
        textarea.setAttribute("aria-hidden", "true");
        textarea.style.position = "fixed";
        textarea.style.top = "0";
        textarea.style.left = "-9999px";
        textarea.style.opacity = "0";

        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();
        textarea.setSelectionRange(0, text.length);

        return document.execCommand("copy");
    } catch {
        return false;
    } finally {
        if (textarea && textarea.parentNode) {
            textarea.parentNode.removeChild(textarea);
        }
    }
}
