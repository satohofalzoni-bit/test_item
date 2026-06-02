ALLOWED_IMAGE_TYPES = {
    "image/jpeg",
    "image/png",
    "image/gif",
    "image/webp",
}
MAX_IMAGE_SIZE = 5 * 1024 * 1024  # 5 MB


def validate_image_file(uploaded_file):
    if uploaded_file.content_type not in ALLOWED_IMAGE_TYPES:
        return "仅支持 JPG、PNG、GIF、WebP 格式"
    if uploaded_file.size > MAX_IMAGE_SIZE:
        return "图片大小不能超过 5MB"
    return None
