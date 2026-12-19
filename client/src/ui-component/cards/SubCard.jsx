// Grupo dentro de un detalle o sección de un formulario: título corto en sustantivo.
import PropTypes from 'prop-types';
import { Box, Paper, Stack, Typography } from '@mui/material';

export default function SubCard({ title, action, children, sx }) {
  return (
    <Paper variant="outlined" sx={{ p: 2, ...sx }}>
      {(title || action) && (
        <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 1.5 }}>
          <Typography variant="h6" component="h3">
            {title}
          </Typography>
          {action}
        </Stack>
      )}
      <Box>{children}</Box>
    </Paper>
  );
}

SubCard.propTypes = { title: PropTypes.node, action: PropTypes.node, children: PropTypes.node, sx: PropTypes.object };
