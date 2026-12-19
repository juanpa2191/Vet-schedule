// Autor por nombre y fecha local (DEC-014). Sin autor: "Sistema". Nunca un id crudo.
import PropTypes from 'prop-types';
import { Stack, Typography } from '@mui/material';
import { fDateTime } from 'utils/formatDate';

export default function LastModifiedCell({ name, date }) {
  return (
    <Stack spacing={0}>
      <Typography variant="body2">{name || 'Sistema'}</Typography>
      <Typography variant="caption" color="text.secondary">
        {fDateTime(date)}
      </Typography>
    </Stack>
  );
}

LastModifiedCell.propTypes = { name: PropTypes.string, date: PropTypes.oneOfType([PropTypes.string, PropTypes.instanceOf(Date)]) };
