// Estado "vacío" de una pantalla (DESIGN_SYSTEM, "Estados de una pantalla"): explica por qué no hay
// nada ("No hay resultados con esos filtros", "Todavía no hay registros") y, si aplica, ofrece la
// acción para salir de ahí (crear el primero, limpiar los filtros).
import PropTypes from 'prop-types';
import { Box, Stack, Typography } from '@mui/material';
import InboxOutlinedIcon from '@mui/icons-material/InboxOutlined';

export default function EmptyState({ title, description, action, icon: Icon = InboxOutlinedIcon, sx }) {
  return (
    <Stack spacing={1.5} sx={{ alignItems: 'center', textAlign: 'center', py: { xs: 4, md: 6 }, px: 2, ...sx }}>
      <Box
        sx={(theme) => ({
          width: 56,
          height: 56,
          borderRadius: '50%',
          display: 'grid',
          placeItems: 'center',
          color: theme.vars.palette.primary.main,
          backgroundColor: `rgba(${theme.vars.palette.primary.mainChannel} / 0.1)`
        })}
      >
        <Icon aria-hidden />
      </Box>
      <Typography variant="h5" component="p">
        {title}
      </Typography>
      {description && (
        <Typography color="text.secondary" sx={{ maxWidth: 420 }}>
          {description}
        </Typography>
      )}
      {action}
    </Stack>
  );
}

EmptyState.propTypes = {
  title: PropTypes.node.isRequired,
  description: PropTypes.node,
  action: PropTypes.node,
  icon: PropTypes.elementType,
  sx: PropTypes.object
};
