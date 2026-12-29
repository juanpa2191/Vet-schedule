// Contenedor de página (DESIGN_SYSTEM): el "PapperBlock" de Dandelion. Uno por página; los botones
// van en `actions`, a la derecha del título (en móvil, debajo y repartiendo el ancho).
// `hideTitleOnMobile`: el título repite el del header; en móvil se omite. La descripción no se
// muestra en móvil, para dejar más espacio al contenido.
import PropTypes from 'prop-types';
import { Box, Paper, Stack, Typography } from '@mui/material';
import config from 'config';
import { SOFT_SHADOW } from 'themes/overrides';

export default function MainCard({ title, description, icon: Icon, actions, children, contentSx, sx, hideTitleOnMobile = false }) {
  return (
    <Paper sx={{ p: { xs: 2, sm: 3 }, mb: 3, boxShadow: SOFT_SHADOW, ...sx }}>
      {(title || actions) && (
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ alignItems: { md: 'center' }, mb: { xs: 2, sm: 3 } }}>
          {Icon && (
            <Box
              aria-hidden
              sx={{
                display: { xs: 'none', sm: 'flex' },
                width: 48,
                height: 48,
                flexShrink: 0,
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: `${config.rounded.small}px`,
                bgcolor: 'primary.light',
                color: 'primary.main',
                boxShadow: (theme) => `0 2px 15px -5px ${theme.vars.palette.primary.main}`
              }}
            >
              <Icon />
            </Box>
          )}
          <Box sx={{ flex: 1, minWidth: 0, display: hideTitleOnMobile || !title ? { xs: 'none', sm: 'block' } : undefined }}>
            {title && (
              <Typography
                variant="h2"
                component="h2"
                sx={{
                  display: hideTitleOnMobile ? { xs: 'none', sm: 'block' } : undefined,
                  fontSize: '1.375rem',
                  fontWeight: 500,
                  color: 'primary.dark'
                }}
              >
                {title}
              </Typography>
            )}
            {description && (
              <Typography variant="body2" color="text.secondary" sx={{ display: { xs: 'none', sm: 'block' }, mt: 0.5 }}>
                {description}
              </Typography>
            )}
          </Box>
          {actions && (
            <Stack
              direction="row"
              spacing={1}
              sx={{ flexWrap: 'wrap', rowGap: 1, alignItems: 'center', '& > *': { flex: { xs: '1 1 auto', md: '0 0 auto' } } }}
            >
              {actions}
            </Stack>
          )}
        </Stack>
      )}
      <Box sx={contentSx}>{children}</Box>
    </Paper>
  );
}

MainCard.propTypes = {
  title: PropTypes.node,
  description: PropTypes.node,
  icon: PropTypes.elementType,
  actions: PropTypes.node,
  children: PropTypes.node,
  contentSx: PropTypes.object,
  sx: PropTypes.object,
  hideTitleOnMobile: PropTypes.bool
};
