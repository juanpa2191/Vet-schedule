import { LinearProgress } from '@mui/material';

export default function Loader() {
  return <LinearProgress color="primary" sx={{ position: 'fixed', top: 0, left: 0, right: 0, zIndex: 2001 }} aria-label="Cargando" />;
}
