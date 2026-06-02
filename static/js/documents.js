const DOC_API = "/api/documents";

const docState = {
    documents: [],
    activeId: null,
    activeDoc: null,
};

let docSaveTimer = null;

async function loadDocuments() {
    const data = await api(DOC_API + "/");
    docState.documents = data.documents;
    if (docState.activeId && !docState.documents.find((d) => d.id === docState.activeId)) {
        docState.activeId = docState.documents.length ? docState.documents[0].id : null;
    }
    if (!docState.activeId && docState.documents.length) {
        docState.activeId = docState.documents[0].id;
    }
}

async function loadActiveDocument() {
    if (!docState.activeId) {
        docState.activeDoc = null;
        return;
    }
    docState.activeDoc = await api(`${DOC_API}/${docState.activeId}/`);
}

function renderDocumentSidebar() {
    const list = $("#document-list");
    list.innerHTML = "";

    docState.documents.forEach((doc) => {
        const li = document.createElement("li");
        li.className = "item-list-entry" + (doc.id === docState.activeId ? " active" : "");
        const icon = FILE_TYPE_ICONS[doc.file_type] || "📄";
        li.innerHTML = `
            <span class="icon">${icon}</span>
            <div class="doc-list-info">
                <span class="name"></span>
                <span class="doc-list-meta">${FILE_TYPE_LABELS[doc.file_type] || doc.file_type} · ${formatFileSize(doc.file_size)}</span>
            </div>`;
        li.querySelector(".name").textContent = doc.title;
        li.addEventListener("click", async () => {
            docState.activeId = doc.id;
            await loadActiveDocument();
            renderDocuments();
        });
        list.appendChild(li);
    });
}

function renderDocumentReader() {
    const doc = docState.activeDoc;
    const empty = $("#doc-empty-state");
    const reader = $("#doc-reader");
    const content = $("#doc-content");

    if (!doc) {
        empty.classList.remove("hidden");
        reader.classList.add("hidden");
        return;
    }

    empty.classList.add("hidden");
    reader.classList.remove("hidden");

    $("#doc-title").value = doc.title;
    $("#doc-meta").textContent = `${FILE_TYPE_LABELS[doc.file_type] || doc.file_type} · ${formatFileSize(doc.file_size)} · ${doc.original_name}`;
    $("#doc-download").href = doc.file_url;
    $("#doc-download").download = doc.original_name;

    content.innerHTML = "";

    if (doc.file_type === "pdf") {
        const iframe = document.createElement("iframe");
        iframe.className = "doc-pdf-viewer";
        iframe.src = doc.file_url;
        iframe.title = doc.title;
        content.appendChild(iframe);
    } else if (doc.file_type === "md") {
        const article = document.createElement("article");
        article.className = "doc-text-viewer doc-markdown";
        article.innerHTML = typeof marked !== "undefined"
            ? marked.parse(doc.text_content || "")
            : `<pre>${doc.text_content || ""}</pre>`;
        content.appendChild(article);
    } else if (doc.file_type === "txt") {
        const pre = document.createElement("pre");
        pre.className = "doc-text-viewer";
        pre.textContent = doc.text_content || "";
        content.appendChild(pre);
    } else if (doc.file_type === "docx") {
        const wrapper = document.createElement("div");
        wrapper.className = "doc-text-viewer doc-docx";
        const notice = document.createElement("p");
        notice.className = "doc-notice";
        notice.textContent = "以下为 Word 文档提取的文本内容，完整格式请下载原文件查看。";
        const pre = document.createElement("pre");
        pre.textContent = doc.text_content || "（未能提取文本内容）";
        wrapper.appendChild(notice);
        wrapper.appendChild(pre);
        content.appendChild(wrapper);
    }
}

function renderDocuments() {
    renderDocumentSidebar();
    renderDocumentReader();
}

async function uploadDocuments(files) {
    for (const file of files) {
        const form = new FormData();
        form.append("file", file);
        const doc = await api(DOC_API + "/", { method: "POST", body: form });
        docState.documents.unshift({
            id: doc.id,
            title: doc.title,
            file_type: doc.file_type,
            file_size: doc.file_size,
            original_name: doc.original_name,
            uploaded_at: doc.uploaded_at,
        });
        docState.activeId = doc.id;
        docState.activeDoc = doc;
    }
    renderDocuments();
}

async function deleteDocument() {
    const doc = docState.activeDoc;
    if (!doc) return;
    showModal("删除文档", `确定删除「${doc.title}」吗？此操作不可恢复。`, async () => {
        await api(`${DOC_API}/${doc.id}/`, { method: "DELETE" });
        docState.documents = docState.documents.filter((d) => d.id !== doc.id);
        docState.activeId = docState.documents.length ? docState.documents[0].id : null;
        await loadActiveDocument();
        renderDocuments();
    });
}

function debouncedSaveDocTitle(title) {
    clearTimeout(docSaveTimer);
    docSaveTimer = setTimeout(async () => {
        if (!docState.activeDoc) return;
        try {
            docState.activeDoc = await api(`${DOC_API}/${docState.activeDoc.id}/`, {
                method: "PATCH",
                body: JSON.stringify({ title }),
            });
            const idx = docState.documents.findIndex((d) => d.id === docState.activeDoc.id);
            if (idx >= 0) docState.documents[idx].title = title;
            renderDocumentSidebar();
        } catch (err) {
            showModal("保存失败", err.message, null);
        }
    }, 400);
}

function setupDocumentUpload(zone) {
    if (!zone) return;
    zone.addEventListener("dragover", (e) => {
        e.preventDefault();
        zone.classList.add("dragover");
    });
    zone.addEventListener("dragleave", () => zone.classList.remove("dragover"));
    zone.addEventListener("drop", (e) => {
        e.preventDefault();
        zone.classList.remove("dragover");
        if (e.dataTransfer.files.length) {
            uploadDocuments(e.dataTransfer.files).catch((err) => showModal("上传失败", err.message, null));
        }
    });
}

function setupDocumentModule() {
    const input = $("#doc-input");

    $("#btn-upload-doc").addEventListener("click", () => input.click());
    input.addEventListener("change", () => {
        if (input.files.length) {
            uploadDocuments(input.files).catch((e) => showModal("上传失败", e.message, null));
            input.value = "";
        }
    });

    setupDocumentUpload($("#doc-upload-zone"));
    $("#doc-title").addEventListener("input", (e) => debouncedSaveDocTitle(e.target.value));
    $("#btn-delete-doc").addEventListener("click", deleteDocument);
}

async function initDocuments() {
    await loadDocuments();
    await loadActiveDocument();
    renderDocuments();
}
