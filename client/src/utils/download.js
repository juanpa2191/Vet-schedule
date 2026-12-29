// Descargas de archivos que devuelve la API (PDF de la fórmula, el recibo y el cierre de caja; reportes, DEC-027).

/** Descarga el Blob como archivo (un window.open después de esperar lo bloquea el navegador). */
export const downloadBlob = (blob, fileName) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const fileNameFrom = (headers, fallback) => {
  const match = /filename="?([^";]+)"?/i.exec(headers?.['content-disposition'] ?? '');
  return match ? match[1] : fallback;
};

/** Guarda la respuesta de axios (blob) como archivo con el nombre que envía el servidor. */
export const saveBlobResponse = (response, fallbackName) => downloadBlob(response.data, fileNameFrom(response.headers, fallbackName));

/** El mensaje de error de una descarga: con responseType blob, el JSON del error llega como Blob. */
export const blobErrorMessage = async (err, fallback) => {
  const data = err?.response?.data;
  if (data && typeof data.text === 'function') {
    try {
      return JSON.parse(await data.text()).message || fallback;
    } catch {
      return fallback;
    }
  }
  return err?.response?.data?.message || fallback;
};
