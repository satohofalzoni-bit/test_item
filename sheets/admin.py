from django.contrib import admin

from .models import Spreadsheet, UploadedImage

admin.site.register(Spreadsheet)


@admin.register(UploadedImage)
class UploadedImageAdmin(admin.ModelAdmin):
    list_display = ["original_name", "spreadsheet", "uploaded_at"]
    list_filter = ["uploaded_at"]
