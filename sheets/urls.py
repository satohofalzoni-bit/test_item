from django.urls import path

from . import views

urlpatterns = [
    path("", views.editor, name="editor"),
    path("api/tables/", views.table_list_create, name="table_list_create"),
    path("api/tables/<int:pk>/", views.table_detail, name="table_detail"),
    path("api/tables/<int:pk>/images/", views.table_images, name="table_images"),
    path("api/images/<int:pk>/", views.image_delete, name="image_delete"),
]
