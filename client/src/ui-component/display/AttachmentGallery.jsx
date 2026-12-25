// Galería de adjuntos (ADR-0020): grilla de miniaturas con título, categoría y fecha. Las imágenes se
// piden con la sesión (useAuthorizedFile) solo cuando la miniatura se ve en pantalla; un PDF muestra su
// ícono y su nombre. Un clic abre la imagen en un visor y el PDF en una pestaña nueva (o lo descarga si
// el navegador bloquea la pestaña). Con `onVoid`, cada adjunto activo se puede anular con un motivo; un
// adjunto anulado se muestra marcado, con su motivo. Sin adjuntos: EmptyState.
//
// `items`: filas de list_attachments (`attId`, `title`, `originalName`, `mime`, `category`, `takenOn`,
// `createdAt`, `state`, `voidReason`). `loadFile(attId, { download })` devuelve la respuesta de la API
// con el Blob. `meta(item)` agrega una línea propia del módulo (por ejemplo, de qué registro es).
import PropTypes from 'prop-types';
import { useCallback, useEffect, useState } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { Box, ButtonBase, Chip, CircularProgress, Grid, IconButton, Paper, Stack, Typography } from '@mui/material';
import DownloadIcon from '@mui/icons-material/Download';
import BlockIcon from '@mui/icons-material/Block';
import PictureAsPdfOutlinedIcon from '@mui/icons-material/PictureAsPdfOutlined';
import BrokenImageOutlinedIcon from '@mui/icons-material/BrokenImageOutlined';
import useAuthorizedFile from 'hooks/useAuthorizedFile';
import BaseDialog from 'ui-component/extended/BaseDialog';
import EmptyState from 'ui-component/display/EmptyState';
import TextInput from 'ui-component/forms/TextInput';
import { fDate, fDateOnly } from 'utils/formatDate';
import { blobErrorMessage, downloadBlob } from 'utils/download';
import { showError } from 'services/ToastService';

const PDF = 'application/pdf';
const REASON_MIN = 3;
const REASON_MAX = 300;
const TILE = { xs: 6, sm: 4, md: 3 };

const nameOf = (item) => item.title || item.originalName || 'Archivo';
const isImage = (item) => String(item.mime).startsWith('image/');

/** Verdadero desde que el elemento entra en pantalla (sin IntersectionObserver, de una vez). */
const useSeen = () => {
  const [node, setNode] = useState(null);
  const [seen, setSeen] = useState(typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    if (seen || !node) return undefined;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        setSeen(true);
        observer.disconnect();
      }
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [node, seen]);
  return [setNode, seen];
};

function Preview({ item, loadFile }) {
  const [ref, seen] = useSeen();
  const image = isImage(item);
  const { url, loading, error } = useAuthorizedFile(image ? item.attId : null, loadFile, { enabled: seen });
  let content;
  if (!image) {
    content = <PictureAsPdfOutlinedIcon color="error" sx={{ fontSize: 48 }} aria-hidden />;
  } else if (url) {
    content = <Box component="img" src={url} alt={nameOf(item)} sx={{ width: '100%', height: '100%', objectFit: 'cover' }} />;
  } else if (error) {
    content = (
      <Stack spacing={0.5} sx={{ alignItems: 'center', px: 1, textAlign: 'center' }}>
        <BrokenImageOutlinedIcon color="disabled" aria-hidden />
        <Typography variant="caption" color="text.secondary">
          Archivo no disponible
        </Typography>
      </Stack>
    );
  } else {
    content = loading ? <CircularProgress size={24} aria-label="Cargando" /> : null;
  }
  return (
    <Box
      ref={ref}
      sx={{ width: '100%', aspectRatio: '4 / 3', display: 'grid', placeItems: 'center', bgcolor: 'grey.100', overflow: 'hidden' }}
    >
      {content}
    </Box>
  );
}

Preview.propTypes = { item: PropTypes.object.isRequired, loadFile: PropTypes.func.isRequired };

function Viewer({ item, loadFile, onClose, onDownload }) {
  const { url, loading, error } = useAuthorizedFile(item?.attId ?? null, loadFile);
  return (
    <BaseDialog
      open={Boolean(item)}
      title={item ? nameOf(item) : ''}
      onClose={onClose}
      onSubmit={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onDownload(item);
      }}
      submitText="Descargar"
      maxWidth="md"
      fullScreenOnMobile
    >
      <Box sx={{ display: 'grid', placeItems: 'center', minHeight: 200 }}>
        {loading && <CircularProgress aria-label="Cargando" />}
        {error && <Typography color="text.secondary">Archivo no disponible.</Typography>}
        {url && item && (
          <Box component="img" src={url} alt={nameOf(item)} sx={{ maxWidth: '100%', maxHeight: '70vh', objectFit: 'contain' }} />
        )}
      </Box>
    </BaseDialog>
  );
}

Viewer.propTypes = {
  item: PropTypes.object,
  loadFile: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
  onDownload: PropTypes.func.isRequired
};

function VoidDialog({ item, onClose, onVoid }) {
  const methods = useForm({ defaultValues: { reason: '' } });
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (item) methods.reset({ reason: '' });
  }, [item, methods]);

  const submit = (event) => {
    event.preventDefault();
    event.stopPropagation();
    methods.handleSubmit(async ({ reason }) => {
      setSaving(true);
      try {
        await onVoid(item, reason.trim());
        onClose();
      } catch {
        // Quien anula ya avisó el error; el diálogo sigue abierto con el motivo escrito.
      } finally {
        setSaving(false);
      }
    })();
  };

  return (
    <BaseDialog
      open={Boolean(item)}
      title={item ? `¿Anular "${nameOf(item)}"?` : ''}
      onClose={onClose}
      onSubmit={submit}
      submitText="Anular"
      saving={saving}
    >
      <FormProvider {...methods}>
        <Stack spacing={2}>
          <Typography variant="body2" color="text.secondary">
            El archivo no se borra: deja de mostrarse en la galería y queda en el historial con este motivo.
          </Typography>
          <TextInput
            name="reason"
            label="Motivo de la anulación"
            type="textarea"
            minRows={2}
            maxLength={REASON_MAX}
            rules={{
              required: 'Falta el motivo.',
              validate: (value) => value.trim().length >= REASON_MIN || `Mínimo ${REASON_MIN} caracteres.`
            }}
          />
        </Stack>
      </FormProvider>
    </BaseDialog>
  );
}

VoidDialog.propTypes = { item: PropTypes.object, onClose: PropTypes.func.isRequired, onVoid: PropTypes.func.isRequired };

export default function AttachmentGallery({
  items,
  loadFile,
  onVoid,
  categoryLabels = {},
  meta,
  emptyTitle = 'Todavía no hay adjuntos',
  emptyDescription
}) {
  const [viewing, setViewing] = useState(null);
  const [voiding, setVoiding] = useState(null);

  const download = useCallback(
    async (item) => {
      try {
        const { data } = await loadFile(item.attId, { download: true });
        downloadBlob(data, item.originalName || nameOf(item));
      } catch (err) {
        showError(await blobErrorMessage(err, 'No se pudo descargar el archivo.'));
      }
    },
    [loadFile]
  );

  // La pestaña se abre antes de esperar el archivo (abrirla después lo bloquea el navegador).
  const openPdf = async (item) => {
    const tab = window.open('', '_blank');
    try {
      const { data } = await loadFile(item.attId);
      const url = URL.createObjectURL(new Blob([data], { type: PDF }));
      if (tab) {
        tab.opener = null;
        tab.location.href = url;
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      } else {
        URL.revokeObjectURL(url);
        downloadBlob(data, item.originalName || `${nameOf(item)}.pdf`);
      }
    } catch (err) {
      tab?.close();
      showError(await blobErrorMessage(err, 'No se pudo abrir el archivo.'));
    }
  };

  if (!items.length) return <EmptyState title={emptyTitle} description={emptyDescription} sx={{ py: { xs: 2, md: 3 } }} />;

  return (
    <>
      <Grid container spacing={1.5} component="ul" sx={{ listStyle: 'none', p: 0, m: 0 }} aria-label="Adjuntos">
        {items.map((item) => {
          const voided = item.state === 'VOIDED';
          const name = nameOf(item);
          const date = item.takenOn ? fDateOnly(item.takenOn) : fDate(item.createdAt);
          const extra = meta?.(item);
          return (
            <Grid key={item.attId} size={TILE} component="li">
              <Paper
                variant="outlined"
                sx={{ height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden', opacity: voided ? 0.7 : 1 }}
              >
                <ButtonBase
                  onClick={() => (isImage(item) ? setViewing(item) : openPdf(item))}
                  aria-label={isImage(item) ? `Ver ${name}` : `Abrir ${name}`}
                  sx={{ display: 'block', width: '100%' }}
                >
                  <Preview item={item} loadFile={loadFile} />
                </ButtonBase>
                <Box sx={{ p: 1, flex: 1, minWidth: 0 }}>
                  <Typography variant="subtitle1" sx={{ fontSize: 14, overflowWrap: 'anywhere' }}>
                    {name}
                  </Typography>
                  <Typography variant="caption" component="p" color="text.secondary">
                    {[categoryLabels[item.category] ?? item.category, date].filter(Boolean).join(' · ')}
                  </Typography>
                  {extra && (
                    <Typography variant="caption" component="p" color="text.secondary">
                      {extra}
                    </Typography>
                  )}
                  {voided && (
                    <Stack spacing={0.5} sx={{ mt: 0.5 }}>
                      <Chip size="small" label="Anulado" sx={{ alignSelf: 'flex-start' }} />
                      {item.voidReason && (
                        <Typography variant="caption" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>
                          Motivo: {item.voidReason}
                        </Typography>
                      )}
                    </Stack>
                  )}
                </Box>
                <Stack direction="row" sx={{ justifyContent: 'flex-end', px: 0.5, pb: 0.5 }}>
                  <IconButton aria-label={`Descargar ${name}`} onClick={() => download(item)} sx={{ width: 44, height: 44 }}>
                    <DownloadIcon fontSize="small" />
                  </IconButton>
                  {onVoid && !voided && (
                    <IconButton aria-label={`Anular ${name}`} color="error" onClick={() => setVoiding(item)} sx={{ width: 44, height: 44 }}>
                      <BlockIcon fontSize="small" />
                    </IconButton>
                  )}
                </Stack>
              </Paper>
            </Grid>
          );
        })}
      </Grid>
      <Viewer item={viewing} loadFile={loadFile} onClose={() => setViewing(null)} onDownload={download} />
      {onVoid && <VoidDialog item={voiding} onClose={() => setVoiding(null)} onVoid={onVoid} />}
    </>
  );
}

AttachmentGallery.propTypes = {
  items: PropTypes.arrayOf(
    PropTypes.shape({
      attId: PropTypes.string.isRequired,
      title: PropTypes.string,
      originalName: PropTypes.string,
      mime: PropTypes.string,
      category: PropTypes.string,
      takenOn: PropTypes.string,
      createdAt: PropTypes.string,
      state: PropTypes.string,
      voidReason: PropTypes.string
    })
  ).isRequired,
  loadFile: PropTypes.func.isRequired,
  onVoid: PropTypes.func,
  categoryLabels: PropTypes.object,
  meta: PropTypes.func,
  emptyTitle: PropTypes.string,
  emptyDescription: PropTypes.string
};
