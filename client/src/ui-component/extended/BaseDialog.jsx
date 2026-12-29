// Diálogo de edición (FRONTEND_STANDARD, "Anatomía de un diálogo"): no se cierra con un clic fuera
// (perdería lo escrito); sí con Cancelar, la ✕ o Esc. `loading` es solo la carga inicial; al guardar,
// el formulario sigue visible y el botón dice `savingText` ("Guardando…"). Con `closable={false}` no se puede cerrar
// (sin ✕, sin Cancelar, sin Esc): solo para un paso obligatorio, como cambiar la contraseña temporal.
// El id del título es propio de cada diálogo (useId): con diálogos anidados (la ficha de la mascota y
// encima la consulta) cada uno se anuncia con su título, no con el del primero que hay en la página.
// La ✕ va fuera del título, para que el nombre del diálogo no termine en "Cerrar".
import PropTypes from 'prop-types';
import { useId } from 'react';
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
  savingText = 'Guardando…',
  maxWidth = 'sm',
  fullScreenOnMobile = false,
  children,
  hideSubmit = false,
  closable = true
}) {
  const isMobile = useMediaQuery((theme) => theme.breakpoints.down('sm'));
  const titleId = useId();

  const handleClose = (_event, reason) => {
    if (!closable || reason === 'backdropClick' || saving) return;
    onClose();
  };

  // Un diálogo abierto desde otro (DEC-052) es su hijo en React aunque no en la página: sin cortar el
  // evento, guardar el registro nuevo también enviaría el formulario que hay detrás.
  const handleSubmit = (event) => {
    event.stopPropagation();
    if (onSubmit) onSubmit(event);
    else event.preventDefault();
  };

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      maxWidth={maxWidth}
      fullWidth
      fullScreen={fullScreenOnMobile && isMobile}
      disableEscapeKeyDown={!closable}
      aria-labelledby={titleId}
    >
      <Box component="form" noValidate onSubmit={handleSubmit} sx={{ display: 'contents' }}>
        <DialogTitle id={titleId} sx={{ pr: closable ? 6 : 3 }}>
          {title}
        </DialogTitle>
        {/* Fuera del título: así el nombre del diálogo es solo su título, sin "Cerrar". */}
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
              {saving ? savingText : submitText}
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
  savingText: PropTypes.string,
  maxWidth: PropTypes.string,
  fullScreenOnMobile: PropTypes.bool,
  children: PropTypes.node,
  hideSubmit: PropTypes.bool,
  closable: PropTypes.bool
};
