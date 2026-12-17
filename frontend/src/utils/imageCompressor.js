const MAX_BYTES = 250 * 1024;

function blobToUrl(blob) {
  return URL.createObjectURL(blob);
}

export async function compressImage(file) {
  if (!file || typeof document === "undefined" || !file.type?.startsWith("image/")) return file;
  const sourceUrl = blobToUrl(file);
  try {
    const image = await new Promise((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = reject;
      element.src = sourceUrl;
    });
    const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
    let quality = 0.86;
    let blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    while (blob && blob.size > MAX_BYTES && quality > 0.4) {
      quality -= 0.08;
      blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    }
    const compressed = blob || file;
    return {
      file: compressed,
      uri: blobToUrl(compressed),
      name: `${file.name.replace(/\.[^/.]+$/, "") || "label"}.jpg`,
      mimeType: "image/jpeg",
      size: compressed.size,
      compressed: compressed.size < file.size,
    };
  } finally {
    URL.revokeObjectURL(sourceUrl);
  }
}

export function formatBytes(bytes = 0) {
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
