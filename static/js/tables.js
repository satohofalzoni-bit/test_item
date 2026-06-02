const TABLE_API = "/api/tables";

const tableState = {
    tables: [],
    activeId: null,
    activeTable: null,
    images: [],
};

let saveTimer = null;
let focusedCell = null;

async function loadTables() {
    const data = await api(TABLE_API + "/");
    tableState.tables = data.tables;
    if (tableState.activeId && !tableState.tables.find((t) => t.id === tableState.activeId)) {
        tableState.activeId = tableState.tables.length ? tableState.tables[0].id : null;
    }
    if (!tableState.activeId && tableState.tables.length) {
        tableState.activeId = tableState.tables[0].id;
    }
}

async function loadActiveTable() {
    if (!tableState.activeId) {
        tableState.activeTable = null;
        tableState.images = [];
        return;
    }
    tableState.activeTable = await api(`${TABLE_API}/${tableState.activeId}/`);
    await loadImages();
}

async function loadImages() {
    if (!tableState.activeId) {
        tableState.images = [];
        return;
    }
    const data = await api(`${TABLE_API}/${tableState.activeId}/images/`);
    tableState.images = data.images;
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
        return `![${img.alt || "图片"}](${img.src})`;
    }
    return el.textContent;
}

async function saveActiveTable(fields) {
    if (!tableState.activeTable) return;
    const updated = await api(`${TABLE_API}/${tableState.activeTable.id}/`, {
        method: "PATCH",
        body: JSON.stringify(fields),
    });
    tableState.activeTable = updated;
    const idx = tableState.tables.findIndex((t) => t.id === updated.id);
    if (idx >= 0) {
        tableState.tables[idx] = { id: updated.id, name: updated.name, updated_at: updated.updated_at };
    }
}

function debouncedSave(fields) {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
        try {
            await saveActiveTable(fields);
            renderTableSidebar();
        } catch (err) {
            showModal("保存失败", err.message, null);
        }
    }, 400);
}

function renderTableSidebar() {
    const list = $("#table-list");
    list.innerHTML = "";
    tableState.tables.forEach((table) => {
        const li = document.createElement("li");
        li.className = "item-list-entry" + (table.id === tableState.activeId ? " active" : "");
        li.innerHTML = `<span class="icon">📄</span><span class="name"></span>`;
        li.querySelector(".name").textContent = table.name;
        li.addEventListener("click", async () => {
            tableState.activeId = table.id;
            await loadActiveTable();
            renderTables();
        });
        list.appendChild(li);
    });
}

function renderTableEditor() {
    const table = tableState.activeTable;
    const empty = $("#table-empty-state");
    const editor = $("#table-editor");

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

    bindTableEvents();
}

function renderTables() {
    renderTableSidebar();
    renderTableEditor();
    if (!$("#image-panel").classList.contains("hidden")) {
        renderImageGallery();
    }
}

function bindTableEvents() {
    const table = tableState.activeTable;
    if (!table) return;

    $("#table-title").oninput = (e) => {
        table.name = e.target.value;
        debouncedSave({ name: table.name });
    };

    document.querySelectorAll("#table-head .cell-inner, #table-body .cell-inner").forEach((el) => {
        el.addEventListener("focus", () => { focusedCell = el; });
        el.addEventListener("blur", () => {
            const value = getCellValue(el);
            if (el.dataset.row !== undefined) {
                table.rows[Number(el.dataset.row)][Number(el.dataset.col)] = value;
            } else if (el.dataset.col !== undefined) {
                table.columns[Number(el.dataset.col)] = value;
            }
            setCellDisplay(el, value);
        });
    });

    $("#table-head").querySelectorAll(".cell-inner").forEach((el) => {
        el.oninput = () => {
            table.columns[Number(el.dataset.col)] = getCellValue(el);
            debouncedSave({ columns: table.columns, rows: table.rows });
        };
    });

    $("#table-body").querySelectorAll(".cell-inner").forEach((el) => {
        el.oninput = () => {
            table.rows[Number(el.dataset.row)][Number(el.dataset.col)] = getCellValue(el);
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
                renderTableEditor();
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
                renderTableEditor();
            });
        };
    });
}

async function createTable() {
    const table = await api(TABLE_API + "/", { method: "POST", body: "{}" });
    tableState.tables.unshift({ id: table.id, name: table.name, updated_at: table.updated_at });
    tableState.activeId = table.id;
    tableState.activeTable = table;
    tableState.images = [];
    renderTables();
}

async function addRow() {
    const table = tableState.activeTable;
    if (!table) return;
    table.rows.push(Array(table.columns.length).fill(""));
    await saveActiveTable({ rows: table.rows });
    renderTableEditor();
}

async function addColumn() {
    const table = tableState.activeTable;
    if (!table) return;
    table.columns.push(`列 ${table.columns.length + 1}`);
    table.rows.forEach((row) => row.push(""));
    await saveActiveTable({ columns: table.columns, rows: table.rows });
    renderTableEditor();
}

async function deleteTable() {
    const table = tableState.activeTable;
    if (!table) return;
    showModal("删除表格", `确定删除「${table.name}」吗？此操作不可恢复。`, async () => {
        await api(`${TABLE_API}/${table.id}/`, { method: "DELETE" });
        tableState.tables = tableState.tables.filter((t) => t.id !== table.id);
        tableState.activeId = tableState.tables.length ? tableState.tables[0].id : null;
        await loadActiveTable();
        renderTables();
    });
}

function toggleImagePanel(show) {
    const panel = $("#image-panel");
    if (show) panel.classList.remove("hidden");
    else panel.classList.add("hidden");
}

function renderImageGallery() {
    const gallery = $("#image-gallery");
    gallery.innerHTML = "";
    if (!tableState.activeTable) {
        gallery.innerHTML = '<p class="image-gallery-empty">请先选择或创建表格</p>';
        return;
    }
    if (!tableState.images.length) {
        gallery.innerHTML = '<p class="image-gallery-empty">暂无图片，请上传</p>';
        return;
    }
    tableState.images.forEach((img) => {
        const card = document.createElement("div");
        card.className = "image-card";
        card.innerHTML = `
            <img src="${img.url}" alt="${img.original_name}">
            <div class="image-card-name">${img.original_name || "图片"}</div>
            <div class="image-card-actions">
                <button class="btn-icon btn-del-image" data-id="${img.id}" title="删除">✕</button>
            </div>`;
        card.addEventListener("click", () => insertImageToCell(img));
        card.querySelector(".btn-del-image").addEventListener("click", (e) => {
            e.stopPropagation();
            deleteImage(img.id);
        });
        gallery.appendChild(card);
    });
}

function insertImageToCell(img) {
    if (!focusedCell || !tableState.activeTable) {
        showModal("提示", "请先在表格中点击要插入图片的单元格。", null);
        return;
    }
    const markdown = `![${img.original_name || "图片"}](${img.url})`;
    if (focusedCell.dataset.row !== undefined) {
        tableState.activeTable.rows[Number(focusedCell.dataset.row)][Number(focusedCell.dataset.col)] = markdown;
        setCellDisplay(focusedCell, markdown);
        saveActiveTable({ rows: tableState.activeTable.rows }).catch((e) => showModal("保存失败", e.message, null));
    } else if (focusedCell.dataset.col !== undefined) {
        tableState.activeTable.columns[Number(focusedCell.dataset.col)] = markdown;
        setCellDisplay(focusedCell, markdown);
        saveActiveTable({ columns: tableState.activeTable.columns, rows: tableState.activeTable.rows }).catch(
            (e) => showModal("保存失败", e.message, null)
        );
    }
}

async function uploadImageFiles(files) {
    if (!tableState.activeId) {
        showModal("提示", "请先选择或创建表格。", null);
        return;
    }
    for (const file of files) {
        const form = new FormData();
        form.append("image", file);
        const img = await api(`${TABLE_API}/${tableState.activeId}/images/`, { method: "POST", body: form });
        tableState.images.unshift(img);
    }
    renderImageGallery();
}

async function deleteImage(id) {
    showModal("删除图片", "确定删除这张图片吗？", async () => {
        await api(`/api/images/${id}/`, { method: "DELETE" });
        tableState.images = tableState.images.filter((i) => i.id !== id);
        renderImageGallery();
    });
}

function setupTableModule() {
    const zone = $("#upload-zone");
    const input = $("#image-input");
    zone.addEventListener("click", () => input.click());
    input.addEventListener("change", () => {
        if (input.files.length) {
            uploadImageFiles(input.files).catch((e) => showModal("上传失败", e.message, null));
            input.value = "";
        }
    });
    zone.addEventListener("dragover", (e) => { e.preventDefault(); zone.classList.add("dragover"); });
    zone.addEventListener("dragleave", () => zone.classList.remove("dragover"));
    zone.addEventListener("drop", (e) => {
        e.preventDefault();
        zone.classList.remove("dragover");
        if (e.dataTransfer.files.length) {
            uploadImageFiles(e.dataTransfer.files).catch((err) => showModal("上传失败", err.message, null));
        }
    });

    $("#btn-new-table").addEventListener("click", () => createTable().catch((e) => showModal("错误", e.message, null)));
    $("#btn-add-row").addEventListener("click", () => addRow().catch((e) => showModal("错误", e.message, null)));
    $("#btn-add-col").addEventListener("click", () => addColumn().catch((e) => showModal("错误", e.message, null)));
    $("#btn-delete-table").addEventListener("click", deleteTable);
    $("#btn-images").addEventListener("click", () => {
        if (!tableState.activeTable) {
            showModal("提示", "请先选择或创建表格。", null);
            return;
        }
        toggleImagePanel(true);
        renderImageGallery();
    });
    $("#btn-close-images").addEventListener("click", () => toggleImagePanel(false));
}

async function initTables() {
    await loadTables();
    await loadActiveTable();
    renderTables();
}
