// PWA opcional (DEC-039). Con VITE_PWA=true registra el service worker; apagada, no hace nada.
// Una versión nueva no se instala sola: se avisa y el usuario decide cuándo recargar, para no perder
// un formulario a medio llenar.
import { toast } from 'react-toastify';
import { registerSW } from 'virtual:pwa-register';

export const PWA_ENABLED = import.meta.env.VITE_PWA === 'true';

export const registerPwa = () => {
  if (!PWA_ENABLED || !('serviceWorker' in navigator)) return;
  const updateSW = registerSW({
    onNeedRefresh() {
      toast.info('Hay una versión nueva de la aplicación. Toca aquí para actualizar.', {
        autoClose: false,
        closeOnClick: true,
        onClick: () => updateSW(true)
      });
    }
  });
};
