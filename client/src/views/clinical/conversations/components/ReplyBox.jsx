// Caja de respuesta (ADR-0023, decisiones 6 y 7). Solo texto, hasta 4.096 caracteres, con su contador.
// Cada mensaje nuevo lleva su Idempotency-Key: se reutiliza en cada intento de enviar ese mismo mensaje
// (doble clic, error de red) y se cambia cuando el servidor lo recibió. En escritorio, Enter envía y
// Mayús+Enter hace un salto de línea; en el celular, Enter es un salto de línea y se envía con el botón.
// Con la ventana de 24 horas cerrada, la caja se bloquea y ofrece "Enviar plantilla" (si el servidor
// dice que se puede; si no, deshabilitado con el motivo).
import PropTypes from 'prop-types';
import { useEffect, useRef, useState } from 'react';
import { Alert, Box, Button, Stack, TextField, Typography, useMediaQuery } from '@mui/material';
import SendIcon from '@mui/icons-material/Send';
import { sendMessageAPI, sendResumeTemplateAPI } from 'api/requests/conversationsApi';
import { newIdempotencyKey } from 'utils/idempotency';
import { apiErrorMessage, showError, showSuccess } from 'services/ToastService';
import { NO_ACCOUNT_TEXT, REPLY_MAX, WINDOW_CLOSED_TEXT } from '../conversationsTerms';

/** Aviso del resultado del envío: 201 aunque el proveedor lo rechace (queda "No se envió"). */
const notifyResult = (data) => {
  if (data.state === 'FAILED') showError(data.error ? `${data.message} ${data.error}` : data.message);
  else showSuccess(data.message);
};

export default function ReplyBox({ cnvId, windowOpen, resumeTemplate, connected, onSent }) {
  const isDesktop = useMediaQuery((theme) => theme.breakpoints.up('md'));
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const messageKey = useRef(newIdempotencyKey());
  const templateKey = useRef(newIdempotencyKey());

  // Otra conversación: caja vacía y claves nuevas.
  useEffect(() => {
    setText('');
    messageKey.current = newIdempotencyKey();
    templateKey.current = newIdempotencyKey();
  }, [cnvId]);

  const trimmed = text.trim();
  const tooLong = text.length > REPLY_MAX;

  const send = async () => {
    if (!trimmed || tooLong || sending) return;
    setSending(true);
    try {
      const { data } = await sendMessageAPI({ cnvId, text }, messageKey.current);
      messageKey.current = newIdempotencyKey();
      setText('');
      notifyResult(data);
      onSent();
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo enviar el mensaje.'));
    } finally {
      setSending(false);
    }
  };

  const sendTemplate = async () => {
    setSending(true);
    try {
      const { data } = await sendResumeTemplateAPI(cnvId, templateKey.current);
      templateKey.current = newIdempotencyKey();
      notifyResult(data);
      onSent();
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo enviar la plantilla.'));
    } finally {
      setSending(false);
    }
  };

  const onKeyDown = (event) => {
    if (isDesktop && event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      send();
    }
  };

  if (!connected) {
    return (
      <Alert severity="info" sx={{ mt: 2 }}>
        {NO_ACCOUNT_TEXT} No se pueden enviar mensajes.
      </Alert>
    );
  }

  if (!windowOpen) {
    return (
      <Stack spacing={1} sx={{ mt: 2 }} data-testid="window-closed">
        <Alert
          severity="warning"
          action={
            <Button
              color="inherit"
              size="small"
              onClick={sendTemplate}
              disabled={sending || !resumeTemplate?.allowed}
              sx={{ minHeight: 44 }}
            >
              {sending ? 'Enviando…' : 'Enviar plantilla'}
            </Button>
          }
        >
          {WINDOW_CLOSED_TEXT}. Para seguir, envía la plantilla &quot;Retomar la conversación&quot;.
        </Alert>
        {!resumeTemplate?.allowed && resumeTemplate?.reason && (
          <Typography variant="caption" color="text.secondary">
            {resumeTemplate.reason}
          </Typography>
        )}
        <TextField multiline minRows={2} disabled placeholder="Escribe un mensaje" slotProps={{ htmlInput: { 'aria-label': 'Mensaje' } }} />
      </Stack>
    );
  }

  return (
    <Box
      component="form"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        send();
      }}
      sx={{ mt: 2 }}
    >
      <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-end' }}>
        <TextField
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={onKeyDown}
          multiline
          minRows={1}
          maxRows={6}
          fullWidth
          placeholder="Escribe un mensaje"
          error={tooLong}
          helperText={`${text.length}/${REPLY_MAX}${tooLong ? ' · Es demasiado largo.' : ''}`}
          slotProps={{ htmlInput: { 'aria-label': 'Mensaje' }, formHelperText: { sx: { textAlign: 'right', mx: 0 } } }}
        />
        <Button
          type="submit"
          variant="contained"
          disabled={!trimmed || tooLong || sending}
          endIcon={<SendIcon />}
          sx={{ minHeight: 44, mb: 2.75, flexShrink: 0 }}
        >
          {sending ? 'Enviando…' : 'Enviar'}
        </Button>
      </Stack>
    </Box>
  );
}

ReplyBox.propTypes = {
  cnvId: PropTypes.string.isRequired,
  windowOpen: PropTypes.bool,
  resumeTemplate: PropTypes.shape({ allowed: PropTypes.bool, reason: PropTypes.string }),
  connected: PropTypes.bool,
  onSent: PropTypes.func.isRequired
};
