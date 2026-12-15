const allowedTypes = new Set([
  "application/pdf",
  "text/plain",
  "application/zip",
  "application/x-zip-compressed",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
]);

const mobileFileTypes = {
  ".avif": "image/avif",
  ".bmp": "image/bmp",
  ".3gp": "video/3gpp",
  ".3g2": "video/3gpp2",
  ".3gpp": "video/3gpp",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".gif": "image/gif",
  ".heic": "image/heic",
  ".heif": "image/heif",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".m4v": "video/x-m4v",
  ".mov": "video/quicktime",
  ".mp4": "video/mp4",
  ".png": "image/png",
  ".pdf": "application/pdf",
  ".ppt": "application/vnd.ms-powerpoint",
  ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ".txt": "text/plain",
  ".xls": "application/vnd.ms-excel",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".webm": "video/webm",
  ".webp": "image/webp",
  ".zip": "application/zip",
};

function isSupportedType(type) {
  return type.startsWith("image/") || type.startsWith("video/") || allowedTypes.has(type);
}

export function getSupportedContentType(file) {
  const fileType = file.type?.toLowerCase() || "";
  if (isSupportedType(fileType)) {
    return fileType;
  }

  if (fileType && fileType !== "application/octet-stream") {
    return "";
  }

  const extension = file.name.match(/\.[^.]+$/)?.[0]?.toLowerCase() || "";
  return mobileFileTypes[extension] || "";
}

export function formatFileSize(size) {
  if (size < 1024 * 1024) {
    return `${Math.max(1, Math.round(size / 1024))} KB`;
  }

  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}
