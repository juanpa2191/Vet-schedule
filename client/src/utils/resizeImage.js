// Reducción de fotos en el navegador antes de subirlas (ADR-0020, decisión 5): lado mayor de hasta
// `maxSide` píxeles, JPEG con `quality`. Volver a dibujar la imagen en un canvas quita los datos EXIF
// (pueden llevar la ubicación GPS de la casa del propietario). El servidor no transforma imágenes.
// Un PDF u otro archivo pasa sin tocar; si el navegador no puede leer la imagen, devuelve el archivo
// original y el servidor decide si lo acepta.

const JPEG = 'image/jpeg';

/** Decodifica la imagen: createImageBitmap (respeta la orientación de la foto) o, si no existe, un <img>. */
const decode = async (file) => {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    return { source: bitmap, width: bitmap.width, height: bitmap.height, release: () => bitmap.close?.() };
  }
  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('No se pudo leer la imagen.'));
      img.src = url;
    });
    return { source: image, width: image.naturalWidth, height: image.naturalHeight, release: () => {} };
  } finally {
    URL.revokeObjectURL(url);
  }
};

const jpegName = (name) => `${String(name || 'foto').replace(/\.[^./\\]+$/, '') || 'foto'}.jpg`;

/**
 * Foto reducida como File JPEG. `resizeImage(file)` → lado mayor 2.048 px al 85 %; la foto de perfil de
 * la mascota usa `{ maxSide: 800 }`. Nunca agranda una imagen chica.
 */
export const resizeImage = async (file, { maxSide = 2048, quality = 0.85 } = {}) => {
  if (!file || !String(file.type).startsWith('image/')) return file;
  let decoded = null;
  try {
    decoded = await decode(file);
    const { width, height } = decoded;
    if (!width || !height) return file;
    const scale = Math.min(1, maxSide / Math.max(width, height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext('2d');
    if (!context) return file;
    // JPEG no tiene transparencia: fondo blanco para un PNG con partes transparentes.
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(decoded.source, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, JPEG, quality));
    if (!blob) return file;
    return new File([blob], jpegName(file.name), { type: JPEG, lastModified: Date.now() });
  } catch {
    return file;
  } finally {
    decoded?.release();
  }
};
