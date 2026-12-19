// Dato de solo lectura en un detalle: la etiqueta arriba (pequeña, gris) y el valor abajo. Sin
// valor muestra "—", nunca un hueco. En el teléfono los datos van en una columna (Grid xs={12}).
import PropTypes from 'prop-types';
import { Box, Typography } from '@mui/material';

export default function LabelValue({ label, value, emptyText = '—', align = 'left', sx }) {
  const isEmpty = value === null || value === undefined || value === '';
  return (
    <Box sx={{ textAlign: align, minWidth: 0, ...sx }}>
      <Typography variant="caption" component="div" color="text.secondary" sx={{ mb: 0.25 }}>
        {label}
      </Typography>
      <Typography
        variant="body1"
        component="div"
        color={isEmpty ? 'text.secondary' : 'text.primary'}
        sx={{ overflowWrap: 'anywhere', fontVariantNumeric: align === 'right' ? 'tabular-nums' : undefined }}
      >
        {isEmpty ? emptyText : value}
      </Typography>
    </Box>
  );
}

LabelValue.propTypes = {
  label: PropTypes.node.isRequired,
  value: PropTypes.node,
  emptyText: PropTypes.string,
  align: PropTypes.oneOf(['left', 'right']),
  sx: PropTypes.object
};
