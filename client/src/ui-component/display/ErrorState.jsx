// Error al cargar una sección que no tiene datos anteriores que mostrar (DESIGN_SYSTEM, "Estados
// de una pantalla"). El mensaje es el del servidor cuando lo hay; "Reintentar" vuelve a pedir.
// Si ya había datos, no se usa este componente: se avisa con showError y los datos se conservan.
import PropTypes from 'prop-types';
import { Button, Stack, Typography } from '@mui/material';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutline';
import RefreshIcon from '@mui/icons-material/Refresh';

export default function ErrorState({ title = 'No se pudo cargar la información.', message, onRetry, sx }) {
  return (
    <Stack role="alert" spacing={1.5} sx={{ alignItems: 'center', textAlign: 'center', py: { xs: 4, md: 6 }, px: 2, ...sx }}>
      <ErrorOutlineIcon color="error" sx={{ fontSize: 40 }} aria-hidden />
      <Typography variant="h5" component="p">
        {title}
      </Typography>
      {message && (
        <Typography color="text.secondary" sx={{ maxWidth: 420 }}>
          {message}
        </Typography>
      )}
      {onRetry && (
        <Button variant="outlined" startIcon={<RefreshIcon />} onClick={onRetry} sx={{ minHeight: 44 }}>
          Reintentar
        </Button>
      )}
    </Stack>
  );
}

ErrorState.propTypes = { title: PropTypes.node, message: PropTypes.node, onRetry: PropTypes.func, sx: PropTypes.object };
