from django.contrib import admin

from .models import Document, Spreadsheet, UploadedImage

admin.site.register(Spreadsheet)


@admin.register(UploadedImage)
class UploadedImageAdmin(admin.ModelAdmin):
    list_display = ["original_name", "spreadsheet", "uploaded_at"]
    list_filter = ["uploaded_at"]


@admin.register(Document)
class DocumentAdmin(admin.ModelAdmin):
    list_display = ["title", "file_type", "original_name", "file_size", "uploaded_at"]
    list_filter = ["file_type", "uploaded_at"]
    search_fields = ["title", "original_name"]
