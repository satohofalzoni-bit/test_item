import json
import os

from django.http import JsonResponse
from django.shortcuts import get_object_or_404, render
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.http import require_http_methods

from .document_utils import extract_text_content, validate_document_file
from .image_utils import validate_image_file
from .models import Document, Spreadsheet, UploadedImage


@ensure_csrf_cookie
def home(request):
    return render(request, "sheets/home.html")


@require_http_methods(["GET", "POST"])
def table_list_create(request):
    if request.method == "GET":
        tables = Spreadsheet.objects.all()
        return JsonResponse({
            "tables": [
                {"id": t.pk, "name": t.name, "updated_at": t.updated_at.isoformat()}
                for t in tables
            ],
        })

    count = Spreadsheet.objects.count()
    sheet = Spreadsheet.objects.create(name=f"表格 {count + 1}")
    return JsonResponse(sheet.to_dict(), status=201)


@require_http_methods(["GET", "PATCH", "DELETE"])
def table_detail(request, pk):
    sheet = get_object_or_404(Spreadsheet, pk=pk)

    if request.method == "GET":
        return JsonResponse(sheet.to_dict())

    if request.method == "DELETE":
        sheet.delete()
        return JsonResponse({"ok": True})

    try:
        data = json.loads(request.body)
    except json.JSONDecodeError:
        return JsonResponse({"error": "无效的 JSON 数据"}, status=400)

    if "name" in data:
        sheet.name = str(data["name"])[:200]
    if "columns" in data:
        if not isinstance(data["columns"], list) or len(data["columns"]) < 1:
            return JsonResponse({"error": "至少需要一列"}, status=400)
        sheet.columns = [str(c) for c in data["columns"]]
    if "rows" in data:
        if not isinstance(data["rows"], list) or len(data["rows"]) < 1:
            return JsonResponse({"error": "至少需要一行"}, status=400)
        col_count = len(sheet.columns)
        sheet.rows = [
            [str(cell) for cell in row[:col_count]] + [""] * max(0, col_count - len(row))
            for row in data["rows"]
        ]

    sheet.save()
    return JsonResponse(sheet.to_dict())


@require_http_methods(["GET", "POST"])
def table_images(request, pk):
    sheet = get_object_or_404(Spreadsheet, pk=pk)

    if request.method == "GET":
        images = sheet.images.all()
        return JsonResponse({
            "images": [img.to_dict(request) for img in images],
        })

    file = request.FILES.get("image")
    if not file:
        return JsonResponse({"error": "请选择图片文件"}, status=400)

    error = validate_image_file(file)
    if error:
        return JsonResponse({"error": error}, status=400)

    img = UploadedImage.objects.create(
        spreadsheet=sheet,
        image=file,
        original_name=file.name[:255],
    )
    return JsonResponse(img.to_dict(request), status=201)


@require_http_methods(["DELETE"])
def image_delete(request, pk):
    img = get_object_or_404(UploadedImage, pk=pk)
    if img.image:
        img.image.delete(save=False)
    img.delete()
    return JsonResponse({"ok": True})


@require_http_methods(["GET", "POST"])
def document_list_create(request):
    if request.method == "GET":
        docs = Document.objects.all()
        return JsonResponse({
            "documents": [doc.to_dict(request) for doc in docs],
        })

    file = request.FILES.get("file")
    if not file:
        return JsonResponse({"error": "请选择文档文件"}, status=400)

    file_type, error = validate_document_file(file)
    if error:
        return JsonResponse({"error": error}, status=400)

    title = request.POST.get("title", "").strip() or os.path.splitext(file.name)[0]
    text_content = extract_text_content(file, file_type)

    doc = Document.objects.create(
        title=title[:255],
        file=file,
        original_name=file.name[:255],
        file_type=file_type,
        file_size=file.size,
        text_content=text_content,
    )
    return JsonResponse(doc.to_dict(request, include_content=True), status=201)


@require_http_methods(["GET", "PATCH", "DELETE"])
def document_detail(request, pk):
    doc = get_object_or_404(Document, pk=pk)

    if request.method == "GET":
        return JsonResponse(doc.to_dict(request, include_content=True))

    if request.method == "DELETE":
        if doc.file:
            doc.file.delete(save=False)
        doc.delete()
        return JsonResponse({"ok": True})

    try:
        data = json.loads(request.body)
    except json.JSONDecodeError:
        return JsonResponse({"error": "无效的 JSON 数据"}, status=400)

    if "title" in data:
        doc.title = str(data["title"])[:255]
        doc.save()

    return JsonResponse(doc.to_dict(request, include_content=True))
