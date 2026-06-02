import os
import uuid

from django.db import models


def default_columns():
    return ["列 1", "列 2", "列 3"]


def default_rows():
    return [["", "", ""], ["", "", ""]]


class Spreadsheet(models.Model):
    name = models.CharField("表格名称", max_length=200, default="未命名表格")
    columns = models.JSONField("列名", default=default_columns)
    rows = models.JSONField("行数据", default=default_rows)
    created_at = models.DateTimeField("创建时间", auto_now_add=True)
    updated_at = models.DateTimeField("更新时间", auto_now=True)

    class Meta:
        verbose_name = "表格"
        verbose_name_plural = "表格"
        ordering = ["-updated_at"]

    def __str__(self):
        return self.name

    def to_dict(self):
        return {
            "id": self.pk,
            "name": self.name,
            "columns": self.columns,
            "rows": self.rows,
            "updated_at": self.updated_at.isoformat(),
        }


def upload_image_path(instance, filename):
    ext = os.path.splitext(filename)[1].lower()
    name = f"{uuid.uuid4().hex}{ext}"
    return f"uploads/sheet_{instance.spreadsheet_id}/{name}"


class UploadedImage(models.Model):
    spreadsheet = models.ForeignKey(
        Spreadsheet,
        on_delete=models.CASCADE,
        related_name="images",
        verbose_name="所属表格",
    )
    image = models.ImageField("图片", upload_to=upload_image_path)
    original_name = models.CharField("原始文件名", max_length=255, blank=True)
    uploaded_at = models.DateTimeField("上传时间", auto_now_add=True)

    class Meta:
        verbose_name = "上传图片"
        verbose_name_plural = "上传图片"
        ordering = ["-uploaded_at"]

    def __str__(self):
        return self.original_name or str(self.pk)

    def to_dict(self, request):
        return {
            "id": self.pk,
            "url": request.build_absolute_uri(self.image.url),
            "original_name": self.original_name,
            "uploaded_at": self.uploaded_at.isoformat(),
        }


def upload_document_path(instance, filename):
    ext = os.path.splitext(filename)[1].lower()
    name = f"{uuid.uuid4().hex}{ext}"
    return f"documents/{name}"


class Document(models.Model):
    class FileType(models.TextChoices):
        PDF = "pdf", "PDF"
        TXT = "txt", "文本"
        MD = "md", "Markdown"
        DOCX = "docx", "Word"

    title = models.CharField("文档标题", max_length=255)
    file = models.FileField("文件", upload_to=upload_document_path)
    original_name = models.CharField("原始文件名", max_length=255)
    file_type = models.CharField("文件类型", max_length=10, choices=FileType.choices)
    file_size = models.PositiveIntegerField("文件大小", default=0)
    text_content = models.TextField("文本内容", blank=True)
    uploaded_at = models.DateTimeField("上传时间", auto_now_add=True)

    class Meta:
        verbose_name = "文档"
        verbose_name_plural = "文档"
        ordering = ["-uploaded_at"]

    def __str__(self):
        return self.title

    def to_dict(self, request, include_content=False):
        data = {
            "id": self.pk,
            "title": self.title,
            "original_name": self.original_name,
            "file_type": self.file_type,
            "file_size": self.file_size,
            "file_url": request.build_absolute_uri(self.file.url),
            "uploaded_at": self.uploaded_at.isoformat(),
        }
        if include_content:
            data["text_content"] = self.text_content
        return data
