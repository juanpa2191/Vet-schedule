// Panel de filtros del teléfono (DEC-051): sube desde abajo con todos los campos. Lo elegido se aplica con
// "Filtrar"; al cerrarlo de otra forma (✕, tocar fuera o deslizar hacia abajo) queda como estaba.
import PropTypes from 'prop-types';
import { Box, Button, IconButton, Stack, SwipeableDrawer, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import FilterControl from './FilterControl';

export default function FilterSheet({ open, onClose, fields, filters }) {
  const cancel = () => {
    filters.cancel();
    onClose();
  };
  const apply = () => {
    filters.apply();
    onClose();
  };
  return (
    <SwipeableDrawer
      anchor="bottom"
      open={open}
      onOpen={() => {}}
      onClose={cancel}
      disableSwipeToOpen
      sx={{ zIndex: (theme) => theme.zIndex.modal }}
      slotProps={{
        paper: {
          role: 'dialog',
          'aria-label': 'Filtros',
          sx: { maxHeight: '88dvh', borderTopLeftRadius: 16, borderTopRightRadius: 16, display: 'flex', flexDirection: 'column' }
        }
      }}
    >
      <Box aria-hidden sx={{ width: 40, height: 4, borderRadius: 2, bgcolor: 'divider', mx: 'auto', mt: 1, flexShrink: 0 }} />
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', pl: 2, pr: 1, py: 0.5, flexShrink: 0 }}>
        <Typography variant="h6">Filtros</Typography>
        <IconButton onClick={cancel} aria-label="Cerrar">
          <CloseIcon />
        </IconButton>
      </Stack>
      <Box
        component="form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          apply();
        }}
        sx={{ display: 'flex', flexDirection: 'column', minHeight: 0 }}
      >
        <Stack spacing={2} sx={{ px: 2, pt: 1, pb: 2, overflowY: 'auto' }}>
          {fields.map((field) => (
            <FilterControl key={field.key} field={field} filters={filters} />
          ))}
        </Stack>
        <Stack
          direction="row"
          spacing={1}
          sx={{ p: 2, pb: 'calc(16px + env(safe-area-inset-bottom))', borderTop: 1, borderColor: 'divider', flexShrink: 0 }}
        >
          <Button fullWidth variant="outlined" onClick={filters.clear} sx={{ minHeight: 44 }}>
            Limpiar
          </Button>
          <Button fullWidth variant="contained" type="submit" sx={{ minHeight: 44 }}>
            Filtrar
          </Button>
        </Stack>
      </Box>
    </SwipeableDrawer>
  );
}

FilterSheet.propTypes = {
  open: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
  fields: PropTypes.array.isRequired,
  filters: PropTypes.object.isRequired
};
