// Aviso mientras el equipo no tiene conexión. La PWA abre desde la caché,
// pero la API no se guarda (DEC-039): sin red no se consultan ni se guardan datos.
import { useEffect, useState } from 'react';
import { Alert } from '@mui/material';

export default function OfflineNotice() {
  const [offline, setOffline] = useState(() => !navigator.onLine);

  useEffect(() => {
    const goOffline = () => setOffline(true);
    const goOnline = () => setOffline(false);
    window.addEventListener('offline', goOffline);
    window.addEventListener('online', goOnline);
    return () => {
      window.removeEventListener('offline', goOffline);
      window.removeEventListener('online', goOnline);
    };
  }, []);

  if (!offline) return null;
  return (
    <Alert severity="warning" role="status" sx={{ mb: 2 }}>
      Sin conexión a internet. Puedes ver esta pantalla, pero no consultar ni guardar datos hasta que vuelva.
    </Alert>
  );
}
