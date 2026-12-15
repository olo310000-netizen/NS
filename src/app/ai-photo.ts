/** Fotos del chat del Profesor IA: se reducen en el navegador antes de mandarlas (lado máximo y JPEG). */
import { AI_LIMITS } from '../lib/ai/config';
import { fitSize } from '../lib/ai/photo';

export class PhotoError extends Error {}

/** La primera imagen de una lista de archivos (al pegar o arrastrar). */
export function firstImage(files: FileList | null | undefined): File | null {
  return Array.from(files ?? []).find(file => file.type.startsWith('image/')) ?? null;
}

/** Reduce la foto (lado largo máximo, JPEG) y la devuelve como data URL. Si aún pesa mucho, baja la calidad y el tamaño. */
export async function preparePhoto(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new PhotoError('Eso no es una imagen.');
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    try {
      await image.decode();
    } catch {
      throw new PhotoError('No se ha podido abrir la foto. Prueba con otra.');
    }
    let side = AI_LIMITS.photo.maxSide;
    let quality = AI_LIMITS.photo.quality;
    for (let attempt = 0; attempt < 5; attempt++) {
      const { width, height } = fitSize(image.naturalWidth, image.naturalHeight, side);
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d');
      if (!context) break;
      // Fondo blanco: las capturas con transparencia no salen negras en JPEG.
      context.fillStyle = '#fff';
      context.fillRect(0, 0, width, height);
      context.drawImage(image, 0, 0, width, height);
      const data = canvas.toDataURL('image/jpeg', quality);
      if (data.startsWith('data:image/jpeg') && data.length <= AI_LIMITS.photo.maxChars) return data;
      quality = Math.max(0.5, quality - 0.1);
      side = Math.round(side * 0.8);
    }
    throw new PhotoError('La foto es demasiado grande. Prueba con otra.');
  } finally {
    URL.revokeObjectURL(url);
  }
}
