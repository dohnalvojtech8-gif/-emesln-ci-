import { ApiError } from '../api/client';

/** Zmenší fotku na JPEG, aby se rychle nahrála i z mobilu. Se `square` ji ořízne na čtverec. */
export async function toJpeg(file: File, { max, square = false }: { max: number; square?: boolean }): Promise<Blob> {
  const src = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = src;
    await img.decode();
    const { naturalWidth: w, naturalHeight: h } = img;
    const sw = square ? Math.min(w, h) : w;
    const sh = square ? Math.min(w, h) : h;
    const scale = Math.min(1, max / Math.max(sw, sh));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(sw * scale);
    canvas.height = Math.round(sh * scale);
    canvas.getContext('2d')!.drawImage(img, (w - sw) / 2, (h - sh) / 2, sw, sh, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.86));
    if (!blob) throw new Error('toBlob');
    return blob;
  } catch {
    throw new ApiError(400, 'IMAGE', 'Tenhle soubor se nepodařilo otevřít jako fotku.');
  } finally {
    URL.revokeObjectURL(src);
  }
}
