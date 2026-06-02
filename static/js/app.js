const API_BASE = "/api/tables";

let state = {
    tables: [],
    activeId: null,
    activeTable: null,
    images: [],
};

let pendingConfirm = null;
let saveTimer = null;
let focusedCell = null;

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

async function loadTables() {
    const data = await api(API_BASE + "/");
    state.tables = data.tables;
    if (state.activeId && !state.tables.find((t) => t.id === state.activeId)) {
        state.activeId = state.tables.length ? state.tables[0].id : null;
    }
    if (!state.activeId && state.tables.length) {
        state.activeId = state.tables[0].id;
    }
}

async function loadActiveTable() {
    if (!state.activeId) {
        state.activeTable = null;
        state.images = [];
        return;
    }
    state.activeTable = await api(`${API_BASE}/${state.activeId}/`);
    await loadImages();
}

async function loadImages() {
    if (!state.activeId) {
        state.images = [];
        return;
    }
    const data = await api(`${API_BASE}/${state.activeId}/images/`);
    state.images = data.images;
}

function parseImageMarkdown(value) {
    const match = String(value).match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
    return match ? { alt: match[1], url: match[2] } : null;
}

function isImageUrl(value) {
    return /^https?:\/\/.+\.(jpg|jpeg|png|gif|webp)(\?.*)?$/i.test(String(value).trim());
}

function setCellDisplay(el, value) {
    const parsed = parseImageMarkdown(value);
    const url = parsed ? parsed.url : isImageUrl(value) ? value.trim() : null;
    if (url) {
        el.classList.add("cell-has-image");
        el.innerHTML = `<img src="${url}" alt="${parsed?.alt || "图片"}" class="cell-image">`;
    } else {
        el.classList.remove("cell-has-image");
        el.textContent = value;
    }
}

function getCellValue(el) {
    const img = el.querySelector("img.cell-image");
    if (img) {
        const alt = img.alt || "图片";
        return `![${alt}](${img.src})`;
    }
    return el.textContent;
}

async function saveActiveTable(fields) {
    if (!state.activeTable) return;
    const updated = await api(`${API_BASE}/${state.activeTable.id}/`, {
        method: "PATCH",
        body: JSON.stringify(fields),
    });
    state.activeTable = updated;
    const idx = state.tables.findIndex((t) => t.id === updated.id);
    if (idx >= 0) {
        state.tables[idx] = { id: updated.id, name: updated.name, updated_at: updated.updated_at };
    }
}

function debouncedSave(fields) {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
        try {
            await saveActiveTable(fields);
            renderSidebar();
        } catch (err) {
            showModal("保存失败", err.message, null);
        }
    }, 400);
}

function renderSidebar() {
    const list = $("#table-list");
    list.innerHTML = "";

    state.tables.forEach((table) => {
        const li = document.createElement("li");
        li.className = "table-list-item" + (table.id === state.activeId ? " active" : "");
        li.innerHTML = `<span class="icon">📄</span><span class="name"></span>`;
        li.querySelector(".name").textContent = table.name;
        li.addEventListener("click", async () => {
            state.activeId = table.id;
            await loadActiveTable();
            render();
        });
        list.appendChild(li);
    });
}

function renderEditor() {
    const table = state.activeTable;
    const empty = $("#empty-state");
    const editor = $("#editor");

    if (!table) {
        empty.classList.remove("hidden");
        editor.classList.add("hidden");
        return;
    }

    empty.classList.add("hidden");
    editor.classList.remove("hidden");

    $("#table-title").value = table.name;
    $("#row-count").textContent = `${table.rows.length} 行 × ${table.columns.length} 列`;

    const thead = $("#table-head");
    const tbody = $("#table-body");
    thead.innerHTML = "";
    tbody.innerHTML = "";

    const headerRow = document.createElement("tr");
    const corner = document.createElement("th");
    corner.className = "row-num";
    corner.textContent = "#";
    headerRow.appendChild(corner);

    table.columns.forEach((col, colIdx) => {
        const th = document.createElement("th");
        th.innerHTML = `
            <div class="col-header">
                <div class="cell-inner" contenteditable="true" data-col="${colIdx}"></div>
                <div class="col-actions">
                    <button class="btn-icon btn-del-col" data-col="${colIdx}" title="删除列">✕</button>
                </div>
            </div>`;
        setCellDisplay(th.querySelector(".cell-inner"), col);
        headerRow.appendChild(th);
    });
    thead.appendChild(headerRow);

    table.rows.forEach((row, rowIdx) => {
        const tr = document.createElement("tr");

        const numCell = document.createElement("td");
        numCell.className = "row-num";
        numCell.innerHTML = `<div class="row-actions"><button class="btn-icon btn-del-row" data-row="${rowIdx}" title="删除行">✕</button></div>`;
        tr.appendChild(numCell);

        row.forEach((cell, colIdx) => {
            const td = document.createElement("td");
            const inner = document.createElement("div");
            inner.className = "cell-inner";
            inner.contentEditable = "true";
            inner.dataset.row = rowIdx;
            inner.dataset.col = colIdx;
            setCellDisplay(inner, cell);
            td.appendChild(inner);
            tr.appendChild(td);
        });

        tbody.appendChild(tr);
    });

    bindEditorEvents();
}

function render() {
    renderSidebar();
    renderEditor();
    if (!$("#image-panel").classList.contains("hidden")) {
        renderImageGallery();
    }
}

function bindEditorEvents() {
    const table = state.activeTable;
    if (!table) return;

    $("#table-title").oninput = (e) => {
        table.name = e.target.value;
        debouncedSave({ name: table.name });
    };

    document.querySelectorAll("#table-head .cell-inner, #table-body .cell-inner").forEach((el) => {
        el.addEventListener("focus", () => {
            focusedCell = el;
        });
        el.addEventListener("blur", () => {
            const colIdx = el.dataset.col;
            const rowIdx = el.dataset.row;
            const value = getCellValue(el);
            if (rowIdx !== undefined) {
                table.rows[Number(rowIdx)][Number(colIdx)] = value;
                setCellDisplay(el, value);
            } else if (colIdx !== undefined) {
                table.columns[Number(colIdx)] = value;
                setCellDisplay(el, value);
            }
        });
    });

    $("#table-head").querySelectorAll(".cell-inner").forEach((el) => {
        el.oninput = () => {
            const colIdx = Number(el.dataset.col);
            table.columns[colIdx] = getCellValue(el);
            debouncedSave({ columns: table.columns, rows: table.rows });
        };
    });

    $("#table-body").querySelectorAll(".cell-inner").forEach((el) => {
        el.oninput = () => {
            const rowIdx = Number(el.dataset.row);
            const colIdx = Number(el.dataset.col);
            table.rows[rowIdx][colIdx] = getCellValue(el);
            debouncedSave({ rows: table.rows });
        };
    });

    document.querySelectorAll(".btn-del-row").forEach((btn) => {
        btn.onclick = (e) => {
            e.stopPropagation();
            const rowIdx = Number(btn.dataset.row);
            if (table.rows.length <= 1) {
                showModal("无法删除", "表格至少需要保留一行。", null);
                return;
            }
            showModal("删除行", `确定删除第 ${rowIdx + 1} 行吗？`, async () => {
                table.rows.splice(rowIdx, 1);
                await saveActiveTable({ rows: table.rows });
                renderEditor();
            });
        };
    });

    document.querySelectorAll(".btn-del-col").forEach((btn) => {
        btn.onclick = (e) => {
            e.stopPropagation();
            const colIdx = Number(btn.dataset.col);
            if (table.columns.length <= 1) {
                showModal("无法删除", "表格至少需要保留一列。", null);
                return;
            }
            showModal("删除列", `确定删除「${table.columns[colIdx]}」列吗？`, async () => {
                table.columns.splice(colIdx, 1);
                table.rows.forEach((row) => row.splice(colIdx, 1));
                await saveActiveTable({ columns: table.columns, rows: table.rows });
                renderEditor();
            });
        };
    });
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

async function createTable() {
    const table = await api(API_BASE + "/", { method: "POST", body: "{}" });
    state.tables.unshift({ id: table.id, name: table.name, updated_at: table.updated_at });
    state.activeId = table.id;
    state.activeTable = table;
    state.images = [];
    render();
}

async function addRow() {
    const table = state.activeTable;
    if (!table) return;
    table.rows.push(Array(table.columns.length).fill(""));
    await saveActiveTable({ rows: table.rows });
    renderEditor();
}

async function addColumn() {
    const table = state.activeTable;
    if (!table) return;
    table.columns.push(`列 ${table.columns.length + 1}`);
    table.rows.forEach((row) => row.push(""));
    await saveActiveTable({ columns: table.columns, rows: table.rows });
    renderEditor();
}

async function deleteTable() {
    const table = state.activeTable;
    if (!table) return;

    showModal("删除表格", `确定删除「${table.name}」吗？此操作不可恢复。`, async () => {
        await api(`${API_BASE}/${table.id}/`, { method: "DELETE" });
        state.tables = state.tables.filter((t) => t.id !== table.id);
        state.activeId = state.tables.length ? state.tables[0].id : null;
        await loadActiveTable();
        render();
    });
}

function toggleImagePanel(show) {
    const panel = $("#image-panel");
    if (show === undefined) {
        panel.classList.toggle("hidden");
    } else if (show) {
        panel.classList.remove("hidden");
    } else {
        panel.classList.add("hidden");
    }
}

function renderImageGallery() {
    const gallery = $("#image-gallery");
    gallery.innerHTML = "";

    if (!state.activeTable) {
        gallery.innerHTML = '<p class="image-gallery-empty">请先选择或创建表格</p>';
        return;
    }

    if (!state.images.length) {
        gallery.innerHTML = '<p class="image-gallery-empty">暂无图片，请上传</p>';
        return;
    }

    state.images.forEach((img) => {
        const card = document.createElement("div");
        card.className = "image-card";
        card.title = "点击插入到选中单元格";
        card.innerHTML = `
            <img src="${img.url}" alt="${img.original_name}">
            <div class="image-card-name">${img.original_name || "图片"}</div>
            <div class="image-card-actions">
                <button class="btn-icon btn-del-image" data-id="${img.id}" title="删除">✕</button>
            </div>`;
        card.querySelector("img").addEventListener("click", (e) => {
            e.stopPropagation();
            insertImageToCell(img);
        });
        card.addEventListener("click", () => insertImageToCell(img));
        card.querySelector(".btn-del-image").addEventListener("click", (e) => {
            e.stopPropagation();
            deleteImage(img.id);
        });
        gallery.appendChild(card);
    });
}

function insertImageToCell(img) {
    if (!focusedCell || !state.activeTable) {
        showModal("提示", "请先在表格中点击要插入图片的单元格。", null);
        return;
    }
    const alt = img.original_name || "图片";
    const markdown = `![${alt}](${img.url})`;
    const rowIdx = focusedCell.dataset.row;
    const colIdx = focusedCell.dataset.col;

    if (rowIdx !== undefined) {
        state.activeTable.rows[Number(rowIdx)][Number(colIdx)] = markdown;
        setCellDisplay(focusedCell, markdown);
        saveActiveTable({ rows: state.activeTable.rows }).catch((e) =>
            showModal("保存失败", e.message, null)
        );
    } else if (colIdx !== undefined) {
        state.activeTable.columns[Number(colIdx)] = markdown;
        setCellDisplay(focusedCell, markdown);
        saveActiveTable({ columns: state.activeTable.columns, rows: state.activeTable.rows }).catch(
            (e) => showModal("保存失败", e.message, null)
        );
    }
}

async function uploadImageFiles(files) {
    if (!state.activeId) {
        showModal("提示", "请先选择或创建表格。", null);
        return;
    }
    for (const file of files) {
        const form = new FormData();
        form.append("image", file);
        const img = await api(`${API_BASE}/${state.activeId}/images/`, {
            method: "POST",
            body: form,
        });
        state.images.unshift(img);
    }
    renderImageGallery();
}

async function deleteImage(id) {
    showModal("删除图片", "确定删除这张图片吗？", async () => {
        await api(`/api/images/${id}/`, { method: "DELETE" });
        state.images = state.images.filter((i) => i.id !== id);
        renderImageGallery();
    });
}

function setupImageUpload() {
    const zone = $("#upload-zone");
    const input = $("#image-input");

    zone.addEventListener("click", () => input.click());
    input.addEventListener("change", () => {
        if (input.files.length) {
            uploadImageFiles(input.files).catch((e) => showModal("上传失败", e.message, null));
            input.value = "";
        }
    });

    zone.addEventListener("dragover", (e) => {
        e.preventDefault();
        zone.classList.add("dragover");
    });
    zone.addEventListener("dragleave", () => zone.classList.remove("dragover"));
    zone.addEventListener("drop", (e) => {
        e.preventDefault();
        zone.classList.remove("dragover");
        if (e.dataTransfer.files.length) {
            uploadImageFiles(e.dataTransfer.files).catch((err) =>
                showModal("上传失败", err.message, null)
            );
        }
    });
}

$("#btn-images").addEventListener("click", () => {
    if (!state.activeTable) {
        showModal("提示", "请先选择或创建表格。", null);
        return;
    }
    toggleImagePanel(true);
    renderImageGallery();
});
$("#btn-close-images").addEventListener("click", () => toggleImagePanel(false));

$("#btn-new-table").addEventListener("click", () => createTable().catch((e) => showModal("错误", e.message, null)));
$("#btn-add-row").addEventListener("click", () => addRow().catch((e) => showModal("错误", e.message, null)));
$("#btn-add-col").addEventListener("click", () => addColumn().catch((e) => showModal("错误", e.message, null)));
$("#btn-delete-table").addEventListener("click", deleteTable);

$("#modal-cancel").addEventListener("click", hideModal);
$(".modal-backdrop").addEventListener("click", hideModal);
$("#modal-confirm").addEventListener("click", async () => {
    if (pendingConfirm) await pendingConfirm();
    hideModal();
});

async function init() {
    try {
        setupImageUpload();
        await loadTables();
        await loadActiveTable();
        render();
    } catch (err) {
        showModal("加载失败", err.message, null);
    }
}

init();
