let currentModule = "tables";

function switchModule(module) {
    currentModule = module;

    document.querySelectorAll(".module-btn").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.module === module);
    });

    $("#sidebar-tables").classList.toggle("hidden", module !== "tables");
    $("#sidebar-documents").classList.toggle("hidden", module !== "documents");
    $("#main-tables").classList.toggle("hidden", module !== "tables");
    $("#main-documents").classList.toggle("hidden", module !== "documents");
}

function setupModuleNav() {
    document.querySelectorAll(".module-btn").forEach((btn) => {
        btn.addEventListener("click", () => switchModule(btn.dataset.module));
    });
}

async function init() {
    setupModal();
    setupModuleNav();
    setupTableModule();
    setupDocumentModule();

    try {
        await Promise.all([initTables(), initDocuments()]);
    } catch (err) {
        showModal("加载失败", err.message, null);
    }
}

init();
