// Diálogo de edición (FRONTEND_STANDARD, "Anatomía de un diálogo"): no se cierra con un clic fuera
// (perdería lo escrito); sí con Cancelar, la ✕ o Esc. `loading` es solo la carga inicial; al guardar,
// el formulario sigue visible y el botón dice "Guardando…". Con `closable={false}` no se puede cerrar
// (sin ✕, sin Cancelar, sin Esc): solo para un paso obligatorio, como cambiar la contraseña temporal.
import PropTypes from 'prop-types';
import { Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, useMediaQuery } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';

export default function BaseDialog({
  open,
  title,
  onClose,
  onSubmit,
  loading = false,
  saving = false,
  submitText = 'Guardar',
  maxWidth = 'sm',
  fullScreenOnMobile = false,
  children,
  hideSubmit = false,
  closable = true
}) {
  const isMobile = useMediaQuery((theme) => theme.breakpoints.down('sm'));

  const handleClose = (_event, reason) => {
    if (!closable || reason === 'backdropClick' || saving) return;
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      maxWidth={maxWidth}
      fullWidth
      fullScreen={fullScreenOnMobile && isMobile}
      disableEscapeKeyDown={!closable}
      aria-labelledby="base-dialog-title"
    >
      <Box component="form" noValidate onSubmit={onSubmit} sx={{ display: 'contents' }}>
        <DialogTitle id="base-dialog-title" sx={{ pr: closable ? 6 : 3 }}>
          {title}
          {closable && (
            <IconButton
              aria-label="Cerrar"
              onClick={() => handleClose(null, 'closeButton')}
              sx={{ position: 'absolute', right: 12, top: 12 }}
              disabled={saving}
            >
              <CloseIcon />
            </IconButton>
          )}
        </DialogTitle>
        <DialogContent dividers>
          {loading ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
              <CircularProgress aria-label="Cargando" />
            </Box>
          ) : (
            children
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          {closable && (
            <Button onClick={() => handleClose(null, 'cancel')} color="inherit" disabled={saving}>
              Cancelar
            </Button>
          )}
          {!hideSubmit && (
            <Button type="submit" variant="contained" disabled={loading || saving}>
              {saving ? 'Guardando…' : submitText}
            </Button>
          )}
        </DialogActions>
      </Box>
    </Dialog>
  );
}

BaseDialog.propTypes = {
  open: PropTypes.bool.isRequired,
  title: PropTypes.node.isRequired,
  onClose: PropTypes.func.isRequired,
  onSubmit: PropTypes.func,
  loading: PropTypes.bool,
  saving: PropTypes.bool,
  submitText: PropTypes.string,
  maxWidth: PropTypes.string,
  fullScreenOnMobile: PropTypes.bool,
  children: PropTypes.node,
  hideSubmit: PropTypes.bool,
  closable: PropTypes.bool
};
