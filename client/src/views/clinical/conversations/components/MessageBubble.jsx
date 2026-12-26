// Un mensaje de la conversación (ADR-0023, decisión 9): los del propietario a la izquierda y los de la
// clínica a la derecha, con su hora; los salientes con su estado (enviado, entregado, leído o "No se
// envió" con "Reintentar", salvo un recordatorio, que se reenvía desde Recordatorios), quién del equipo
// lo escribió, "Desde el celular" o "Recordatorio", y la etiqueta "Plantilla". Los archivos se piden con
// la sesión (useAuthorizedFile): la foto en miniatura que abre un visor, el PDF en una pestaña nueva y la
// nota de voz con su reproductor.
import PropTypes from 'prop-types';
import { useState } from 'react';
import { Box, Button, ButtonBase, Chip, CircularProgress, Paper, Stack, Typography } from '@mui/material';
import ScheduleIcon from '@mui/icons-material/Schedule';
import DoneIcon from '@mui/icons-material/Done';
import DoneAllIcon from '@mui/icons-material/DoneAll';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutline';
import PictureAsPdfOutlinedIcon from '@mui/icons-material/PictureAsPdfOutlined';
import { getMessageFileAPI } from 'api/requests/conversationsApi';
import useAuthorizedFile from 'hooks/useAuthorizedFile';
import BaseDialog from 'ui-component/extended/BaseDialog';
import { blobErrorMessage, downloadBlob } from 'utils/download';
import { fFileSize } from 'utils/formatNumber';
import { showError } from 'services/ToastService';
import { isPdf, messageTime, OUT_STATE_LABELS, outboundAuthor } from '../conversationsTerms';

const loadFile = (cmsId) => getMessageFileAPI(cmsId);

const STATE_ICONS = { PENDING: ScheduleIcon, SENT: DoneIcon, DELIVERED: DoneAllIcon, READ: DoneAllIcon, FAILED: ErrorOutlineIcon };

const download = async (message) => {
  try {
    const { data } = await getMessageFileAPI(message.cmsId, { download: true });
    downloadBlob(data, message.file?.name || 'archivo');
  } catch (err) {
    showError(await blobErrorMessage(err, 'No se pudo descargar el archivo.'));
  }
};

function ImageViewer({ message, onClose }) {
  const { url, loading, error } = useAuthorizedFile(message?.cmsId ?? null, loadFile);
  return (
    <BaseDialog
      open={Boolean(message)}
      title={message?.file?.name || 'Foto'}
      onClose={onClose}
      onSubmit={(event) => {
        event.preventDefault();
        download(message);
      }}
      submitText="Descargar"
      maxWidth="md"
      fullScreenOnMobile
    >
      <Box sx={{ display: 'grid', placeItems: 'center', minHeight: 200 }}>
        {loading && <CircularProgress aria-label="Cargando" />}
        {error && <Typography color="text.secondary">Archivo no disponible.</Typography>}
        {url && <Box component="img" src={url} alt="Foto del mensaje" sx={{ maxWidth: '100%', maxHeight: '70vh', objectFit: 'contain' }} />}
      </Box>
    </BaseDialog>
  );
}

ImageViewer.propTypes = { message: PropTypes.object, onClose: PropTypes.func.isRequired };

function ImageThumb({ message, onOpen }) {
  const { url, loading, error } = useAuthorizedFile(message.cmsId, loadFile);
  let content = null;
  if (url) content = <Box component="img" src={url} alt="Foto del mensaje" sx={{ width: '100%', height: '100%', objectFit: 'cover' }} />;
  else if (error) content = <Typography variant="caption">Archivo no disponible</Typography>;
  else if (loading) content = <CircularProgress size={24} aria-label="Cargando" />;
  return (
    <ButtonBase
      onClick={onOpen}
      aria-label="Ver la foto"
      sx={{
        width: 220,
        maxWidth: '100%',
        aspectRatio: '4 / 3',
        borderRadius: 1,
        overflow: 'hidden',
        bgcolor: 'grey.100',
        display: 'grid',
        placeItems: 'center'
      }}
    >
      {content}
    </ButtonBase>
  );
}

ImageThumb.propTypes = { message: PropTypes.object.isRequired, onOpen: PropTypes.func.isRequired };

function AudioPlayer({ message }) {
  const { url, error } = useAuthorizedFile(message.cmsId, loadFile);
  if (error) return <Typography variant="caption">Nota de voz no disponible</Typography>;
  if (!url) return <CircularProgress size={20} aria-label="Cargando" />;
  return <Box component="audio" controls src={url} aria-label="Nota de voz" sx={{ width: 260, maxWidth: '100%' }} />;
}

AudioPlayer.propTypes = { message: PropTypes.object.isRequired };

// La pestaña se abre antes de esperar el archivo (abrirla después la bloquea el navegador).
const openPdf = async (message) => {
  const tab = window.open('', '_blank');
  try {
    const { data } = await getMessageFileAPI(message.cmsId);
    const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
    if (tab) {
      tab.opener = null;
      tab.location.href = url;
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } else {
      URL.revokeObjectURL(url);
      downloadBlob(data, message.file?.name || 'documento.pdf');
    }
  } catch (err) {
    tab?.close();
    showError(await blobErrorMessage(err, 'No se pudo abrir el archivo.'));
  }
};

function MessageFile({ message, onOpenImage }) {
  const { file, type } = message;
  if (!file) return null;
  if (type === 'IMAGE') return <ImageThumb message={message} onOpen={onOpenImage} />;
  if (type === 'AUDIO') return <AudioPlayer message={message} />;
  if (isPdf(file) || type === 'DOCUMENT') {
    return (
      <Button
        variant="outlined"
        size="small"
        startIcon={<PictureAsPdfOutlinedIcon />}
        onClick={() => openPdf(message)}
        sx={{ justifyContent: 'flex-start', minHeight: 44, textTransform: 'none', maxWidth: '100%' }}
      >
        <Box component="span" sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {file.name || 'Documento PDF'}
          {file.size ? ` · ${fFileSize(file.size)}` : ''}
        </Box>
      </Button>
    );
  }
  return null;
}

MessageFile.propTypes = { message: PropTypes.object.isRequired, onOpenImage: PropTypes.func.isRequired };

export default function MessageBubble({ message, onRetry, canRetry, retrying }) {
  const [viewing, setViewing] = useState(null);
  const outbound = message.direction === 'OUT';
  const failed = outbound && message.state === 'FAILED';
  const StateIcon = outbound ? STATE_ICONS[message.state] : null;
  const author = outbound ? outboundAuthor(message) : null;
  let iconColor = 'action';
  if (failed) iconColor = 'error';
  else if (message.state === 'READ') iconColor = 'primary';
  return (
    <Stack
      component="li"
      sx={{ alignItems: outbound ? 'flex-end' : 'flex-start', listStyle: 'none' }}
      data-testid="message-bubble"
      data-direction={message.direction}
    >
      <Paper
        variant="outlined"
        sx={(theme) => ({
          px: 1.5,
          py: 1,
          maxWidth: { xs: '88%', md: '70%' },
          borderRadius: 2,
          borderColor: failed ? 'error.main' : 'divider',
          bgcolor: outbound ? `rgba(${theme.vars.palette.primary.mainChannel} / 0.10)` : 'background.paper'
        })}
      >
        <Stack spacing={0.75}>
          {(author || message.type === 'TEMPLATE') && (
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }} useFlexGap>
              {author && (
                <Typography variant="caption" sx={{ fontWeight: 600 }} color="text.secondary">
                  {author}
                </Typography>
              )}
              {message.type === 'TEMPLATE' && <Chip size="small" variant="outlined" label="Plantilla" />}
            </Stack>
          )}
          <MessageFile message={message} onOpenImage={() => setViewing(message)} />
          {message.text && (
            <Typography
              variant="body2"
              sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontStyle: message.type === 'UNSUPPORTED' ? 'italic' : 'normal' }}
            >
              {message.text}
            </Typography>
          )}
          <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', justifyContent: 'flex-end' }}>
            <Typography variant="caption" color="text.secondary">
              {messageTime(message.at)}
            </Typography>
            {StateIcon && (
              <Stack direction="row" spacing={0.25} sx={{ alignItems: 'center' }}>
                <StateIcon fontSize="inherit" color={iconColor} aria-hidden />
                <Typography variant="caption" color={failed ? 'error.main' : 'text.secondary'}>
                  {OUT_STATE_LABELS[message.state] ?? message.state}
                </Typography>
              </Stack>
            )}
          </Stack>
          {failed && message.error && (
            <Typography variant="caption" color="error.main">
              {message.error}
            </Typography>
          )}
        </Stack>
      </Paper>
      {failed && canRetry && !message.remId && !message.fromPhone && (
        <Button size="small" color="error" onClick={() => onRetry(message)} disabled={retrying} sx={{ mt: 0.5, minHeight: 44 }}>
          {retrying ? 'Reintentando…' : 'Reintentar'}
        </Button>
      )}
      {message.type === 'IMAGE' && <ImageViewer message={viewing} onClose={() => setViewing(null)} />}
    </Stack>
  );
}

MessageBubble.propTypes = {
  message: PropTypes.object.isRequired,
  onRetry: PropTypes.func,
  canRetry: PropTypes.bool,
  retrying: PropTypes.bool
};
