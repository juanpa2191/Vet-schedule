// Indicador de carga en el lugar donde aparecerá el contenido ("primera carga" de una sección).
// Con `label` muestra el texto al lado ("Cargando…"); siempre lo anuncia al lector de pantalla.
// Para la carga de una página entera se usa Loader (barra arriba), no este.
import PropTypes from 'prop-types';
import { CircularProgress, Stack, Typography } from '@mui/material';

const SIZES = { small: 18, medium: 28, large: 40 };

export default function Spinner({ label = 'Cargando…', showLabel = true, size = 'medium', center = false, sx }) {
  return (
    <Stack
      direction="row"
      spacing={1.5}
      role="status"
      aria-live="polite"
      sx={{ alignItems: 'center', justifyContent: center ? 'center' : 'flex-start', py: center ? 4 : 0, ...sx }}
    >
      <CircularProgress size={SIZES[size]} aria-label={label} />
      {showLabel && (
        <Typography color="text.secondary" variant={size === 'small' ? 'caption' : 'body1'}>
          {label}
        </Typography>
      )}
    </Stack>
  );
}

Spinner.propTypes = {
  label: PropTypes.string,
  showLabel: PropTypes.bool,
  size: PropTypes.oneOf(['small', 'medium', 'large']),
  center: PropTypes.bool,
  sx: PropTypes.object
};
