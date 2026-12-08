/** Long side of the image sent for scanning: under Claude's own resize limit, well under
 * 1 MB as JPEG (about 2,400 image tokens for a 4:3 photo). */
export const MAX_LONG_SIDE = 1568;
const JPEG_QUALITY = 0.8;

/** Width and height scaled down (never up) so the long side is at most `maxLong`. */
export function fitWithin(
  width: number,
  height: number,
  maxLong: number = MAX_LONG_SIDE,
): { width: number; height: number } {
  const scale = Math.min(1, maxLong / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/**
 * Re-encodes a photo as a resized JPEG in memory (browser only). EXIF orientation is applied
 * and the metadata (location, device) is dropped by the re-encode. Nothing is stored.
 */
export async function resizeToJpeg(file: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(file, {
    imageOrientation: "from-image",
  });
  const canvas = document.createElement("canvas");
  try {
    const { width, height } = fitWithin(bitmap.width, bitmap.height);
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas is not available.");
    context.drawImage(bitmap, 0, 0, width, height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (blob) =>
          blob
            ? resolve(blob)
            : reject(new Error("Couldn't encode the photo.")),
        "image/jpeg",
        JPEG_QUALITY,
      ),
    );
  } finally {
    bitmap.close();
    // Frees the canvas memory now; iOS Safari caps the total and retries would hit the cap.
    canvas.width = 0;
    canvas.height = 0;
  }
}
