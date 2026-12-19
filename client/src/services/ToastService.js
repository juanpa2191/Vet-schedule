// Avisos al usuario (FRONTEND_STANDARD, regla 7). Todo catch de una pantalla termina en showError.
import { toast } from 'react-toastify';

export const showSuccess = (message) => toast.success(message || 'Listo.');

export const showError = (message) => toast.error(message || 'Ocurrió un error. Intenta de nuevo.');

/** Mensaje del servidor o el de respaldo, sin registrar el error (puede traer el body con credenciales). */
export const apiErrorMessage = (err, fallback) => err?.response?.data?.message || fallback;
