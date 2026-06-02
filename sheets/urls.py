from django.urls import path

from . import views

urlpatterns = [
    path("", views.home, name="home"),
    path("api/tables/", views.table_list_create, name="table_list_create"),
    path("api/tables/<int:pk>/", views.table_detail, name="table_detail"),
    path("api/tables/<int:pk>/images/", views.table_images, name="table_images"),
    path("api/images/<int:pk>/", views.image_delete, name="image_delete"),
    path("api/documents/", views.document_list_create, name="document_list_create"),
    path("api/documents/<int:pk>/", views.document_detail, name="document_detail"),
]
