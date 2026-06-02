let pendingConfirm = null;

const $ = (sel) => document.querySelector(sel);

function getCookie(name) {
    const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
    return match ? decodeURIComponent(match[1]) : "";
}

async function api(url, options = {}) {
    const headers = {
        "X-CSRFToken": getCookie("csrftoken"),
        ...options.headers,
    };
    if (!(options.body instanceof FormData)) {
        headers["Content-Type"] = "application/json";
    }
    const response = await fetch(url, { ...options, headers });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
        throw new Error(data.error || "请求失败");
    }
    return data;
}

function showModal(title, message, onConfirm) {
    pendingConfirm = onConfirm;
    $("#modal-title").textContent = title;
    $("#modal-message").textContent = message;
    $("#modal").classList.remove("hidden");
    $("#modal-confirm").classList.toggle("hidden", !onConfirm);
}

function hideModal() {
    $("#modal").classList.add("hidden");
    pendingConfirm = null;
}

function formatFileSize(bytes) {
    if (bytes < 1024) return bytes + " B";
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
    return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}

function setupModal() {
    $("#modal-cancel").addEventListener("click", hideModal);
    $(".modal-backdrop").addEventListener("click", hideModal);
    $("#modal-confirm").addEventListener("click", async () => {
        if (pendingConfirm) await pendingConfirm();
        hideModal();
    });
}

const FILE_TYPE_LABELS = {
    pdf: "PDF",
    txt: "文本",
    md: "Markdown",
    docx: "Word",
};

const FILE_TYPE_ICONS = {
    pdf: "📕",
    txt: "📄",
    md: "📝",
    docx: "📘",
};
