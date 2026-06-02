import os

MAX_DOCUMENT_SIZE = 20 * 1024 * 1024  # 20 MB

ALLOWED_EXTENSIONS = {
    ".pdf": "pdf",
    ".txt": "txt",
    ".md": "md",
    ".docx": "docx",
}


def detect_file_type(filename):
    ext = os.path.splitext(filename)[1].lower()
    return ALLOWED_EXTENSIONS.get(ext)


def validate_document_file(uploaded_file):
    file_type = detect_file_type(uploaded_file.name)
    if not file_type:
        return None, "仅支持 PDF、TXT、Markdown、DOCX 格式"
    if uploaded_file.size > MAX_DOCUMENT_SIZE:
        return None, "文档大小不能超过 20MB"
    return file_type, None


def extract_text_content(uploaded_file, file_type):
    if file_type in ("txt", "md"):
        raw = uploaded_file.read()
        uploaded_file.seek(0)
        for encoding in ("utf-8", "gbk", "gb2312", "latin-1"):
            try:
                return raw.decode(encoding)
            except UnicodeDecodeError:
                continue
        return raw.decode("utf-8", errors="replace")

    if file_type == "docx":
        from docx import Document

        uploaded_file.seek(0)
        doc = Document(uploaded_file)
        uploaded_file.seek(0)
        paragraphs = [p.text for p in doc.paragraphs if p.text.strip()]
        return "\n\n".join(paragraphs)

    return ""
