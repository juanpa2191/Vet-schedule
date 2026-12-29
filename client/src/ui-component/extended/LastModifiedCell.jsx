// Autor por nombre y fecha local (DEC-014). Sin autor: "Sistema". Nunca un id crudo. En móvil (pie de
// la tarjeta) va en una línea; desde md, en dos (celda de la tabla).
import PropTypes from 'prop-types';
import { Stack, Typography } from '@mui/material';
import { fDateTime } from 'utils/formatDate';

export default function LastModifiedCell({ name, date }) {
  return (
    <Stack
      direction={{ xs: 'row', md: 'column' }}
      spacing={{ xs: 1, md: 0 }}
      sx={{ flexWrap: 'wrap', alignItems: { xs: 'baseline', md: 'flex-start' } }}
    >
      <Typography variant="body2" sx={{ fontSize: { xs: '0.75rem', md: undefined } }}>
        {name || 'Sistema'}
      </Typography>
      <Typography variant="caption" color="text.secondary">
        {fDateTime(date)}
      </Typography>
    </Stack>
  );
}

LastModifiedCell.propTypes = { name: PropTypes.string, date: PropTypes.oneOfType([PropTypes.string, PropTypes.instanceOf(Date)]) };
