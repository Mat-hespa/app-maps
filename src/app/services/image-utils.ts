/**
 * Compressão de imagens no navegador (canvas), para guardar as fotos no
 * Firestore sem precisar do Firebase Storage (que exige o plano pago Blaze).
 * Um documento do Firestore aceita até 1 MiB, então cada foto é reduzida
 * até caber com folga.
 */

export interface CompressedImage {
  dataUrl: string;
  width: number;
  height: number;
}

const MAX_DOC_CHARS = 900_000; // margem abaixo de 1 MiB

async function loadBitmap(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if ('createImageBitmap' in window) {
    try {
      // respeita a orientação EXIF (fotos do celular "deitadas")
      return await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions);
    } catch {
      /* cai para o <img> abaixo */
    }
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = (e) => { URL.revokeObjectURL(url); reject(e); };
    img.src = url;
  });
}

function draw(source: ImageBitmap | HTMLImageElement, maxSide: number, quality: number): CompressedImage {
  const sw = 'naturalWidth' in source ? source.naturalWidth : source.width;
  const sh = 'naturalHeight' in source ? source.naturalHeight : source.height;
  const scale = Math.min(1, maxSide / Math.max(sw, sh));
  const width = Math.round(sw * scale);
  const height = Math.round(sh * scale);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, width, height);
  return { dataUrl: canvas.toDataURL('image/jpeg', quality), width, height };
}

/** Gera a versão grande (para o álbum) e a miniatura (grade, pin e capa). */
export async function compressPhoto(file: Blob): Promise<{ full: CompressedImage; thumb: CompressedImage }> {
  const bitmap = await loadBitmap(file);
  let side = 1600;
  let quality = 0.8;
  let full = draw(bitmap, side, quality);
  while (full.dataUrl.length > MAX_DOC_CHARS && side > 640) {
    side = Math.round(side * 0.82);
    quality = Math.max(0.6, quality - 0.05);
    full = draw(bitmap, side, quality);
  }
  const thumb = draw(bitmap, 420, 0.72);
  if ('close' in bitmap) bitmap.close();
  return { full, thumb };
}
