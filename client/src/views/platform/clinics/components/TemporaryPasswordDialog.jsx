// Contraseña temporal del primer administrador (ADR-0015, decisión 4). El servidor la entrega solo en la
// respuesta de crear: aquí se muestra una vez, con botón para copiarla. No se cierra con un clic afuera
// ni con Esc (se perdería), solo con "Ya la guardé".
import PropTypes from 'prop-types';
import { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Stack,
  Tooltip,
  Typography
} from '@mui/material';
import CheckIcon from '@mui/icons-material/Check';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import LabelValue from 'ui-component/display/LabelValue';
import { showError } from 'services/ToastService';

export default function TemporaryPasswordDialog({ credentials, onClose }) {
  const [copied, setCopied] = useState(false);
  const open = Boolean(credentials);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(credentials.temporaryPassword);
      setCopied(true);
    } catch {
      showError('No se pudo copiar. Selecciona la contraseña y cópiala a mano.');
    }
  };

  const close = () => {
    setCopied(false);
    onClose();
  };

  return (
    <Dialog open={open} maxWidth="xs" fullWidth aria-labelledby="temporary-password-title">
      <DialogTitle id="temporary-password-title">Acceso del administrador</DialogTitle>
      <DialogContent dividers>
        {credentials && (
          <Stack spacing={2}>
            <Alert severity="warning">
              Guarda esta contraseña ahora: no se volverá a mostrar. Entrégala al administrador de la clínica por un medio seguro.
            </Alert>
            <LabelValue label="Correo" value={credentials.adminEmail} />
            <Box>
              <Typography variant="caption" color="text.secondary" component="p">
                Contraseña temporal
              </Typography>
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                <Typography
                  component="code"
                  data-testid="temporary-password"
                  sx={{ fontFamily: 'monospace', fontSize: '1.125rem', wordBreak: 'break-all', userSelect: 'all' }}
                >
                  {credentials.temporaryPassword}
                </Typography>
                <Tooltip title={copied ? 'Copiada' : 'Copiar'}>
                  <IconButton onClick={copy} aria-label="Copiar contraseña" sx={{ minWidth: 44, minHeight: 44 }}>
                    {copied ? <CheckIcon color="success" /> : <ContentCopyIcon />}
                  </IconButton>
                </Tooltip>
              </Stack>
            </Box>
            <Typography variant="body2" color="text.secondary">
              Al entrar por primera vez, la aplicación le pedirá cambiarla antes de continuar.
            </Typography>
          </Stack>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button variant="contained" onClick={close} sx={{ minHeight: 44 }}>
          Ya la guardé
        </Button>
      </DialogActions>
    </Dialog>
  );
}

TemporaryPasswordDialog.propTypes = {
  credentials: PropTypes.shape({ adminEmail: PropTypes.string, temporaryPassword: PropTypes.string }),
  onClose: PropTypes.func.isRequired
};
