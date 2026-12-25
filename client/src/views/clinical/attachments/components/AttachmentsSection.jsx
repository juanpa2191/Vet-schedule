// Adjuntos de un registro clínico o de una mascota (ADR-0020). En el detalle de una consulta, vacunación
// o desparasitación (con `clrId`) sube y lista los del registro, también cerrado; en la ficha de la
// mascota (sin `clrId`, sección "Archivos") lista todos los de la mascota con filtro por categoría y sube
// sin registro. Las fotos se reducen en el navegador antes de subir (resizeImage, 2.048 px). Cada archivo
// elegido abre una subida con su propia Idempotency-Key, reutilizada si se reintenta. Permisos: 270 ver,
// 271 subir, 272 anular (y ver los anulados). Quien la monta la oculta en un registro anulado.
import PropTypes from 'prop-types';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { Alert, Box, Button, FormControlLabel, Grid, LinearProgress, MenuItem, Stack, Switch, TextField, Typography } from '@mui/material';
import { getAttachmentFileAPI, listAttachmentsAPI, uploadAttachmentAPI, voidAttachmentAPI } from 'api/requests/attachmentsApi';
import useCanDo from 'hooks/useCanDo';
import SubCard from 'ui-component/cards/SubCard';
import AttachmentGallery from 'ui-component/display/AttachmentGallery';
import ErrorState from 'ui-component/display/ErrorState';
import Spinner from 'ui-component/display/Spinner';
import DateField from 'ui-component/forms/DateField';
import FileDropzone from 'ui-component/forms/FileDropzone';
import RadioGroupField from 'ui-component/forms/RadioGroupField';
import TextInput from 'ui-component/forms/TextInput';
import { fFileSize } from 'utils/formatNumber';
import { newIdempotencyKey } from 'utils/idempotency';
import { resizeImage } from 'utils/resizeImage';
import { apiErrorMessage, showError, showSuccess } from 'services/ToastService';
import { ATTACHMENT_PHOTO_SIDE, CATEGORY_LABELS, CATEGORY_OPTIONS, PRIVACY_WARNING, recordLine, TITLE_MAX } from '../attachmentsTerms';

const EMPTY_FORM = { category: null, title: '', takenOn: null };
const LIMIT = 100;
const prepareFile = (file) => resizeImage(file, { maxSide: ATTACHMENT_PHOTO_SIDE });
const loadFile = (attId, options) => getAttachmentFileAPI(attId, options);

/** Filtro por categoría y, con el permiso de anular, "Ver anulados" (sección Archivos de la ficha). */
function FilesFilter({ category, onCategory, includeVoided, onIncludeVoided, canVoid }) {
  return (
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ alignItems: { sm: 'center' } }}>
      <TextField
        select
        size="small"
        label="Filtrar por categoría"
        value={category}
        onChange={(event) => onCategory(event.target.value)}
        sx={{ minWidth: { sm: 220 } }}
      >
        <MenuItem value="">Todas</MenuItem>
        {CATEGORY_OPTIONS.map((option) => (
          <MenuItem key={option.value} value={option.value}>
            {option.label}
          </MenuItem>
        ))}
      </TextField>
      {canVoid && (
        <FormControlLabel
          control={<Switch checked={includeVoided} onChange={(event) => onIncludeVoided(event.target.checked)} />}
          label="Ver anulados"
        />
      )}
    </Stack>
  );
}

FilesFilter.propTypes = {
  category: PropTypes.string.isRequired,
  onCategory: PropTypes.func.isRequired,
  includeVoided: PropTypes.bool.isRequired,
  onIncludeVoided: PropTypes.func.isRequired,
  canVoid: PropTypes.bool.isRequired
};

/** Elegir el archivo, la categoría, el título y la fecha, y subirlo. */
function UploadForm({ petId, clrId, onUploaded }) {
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const idempotencyKey = useRef(null);
  const methods = useForm({ defaultValues: EMPTY_FORM });

  const chooseFile = (chosen) => {
    setFile(chosen);
    // Un archivo nuevo es una subida nueva: su clave sirve para todos sus reintentos.
    idempotencyKey.current = newIdempotencyKey();
  };

  const discardFile = () => {
    setFile(null);
    idempotencyKey.current = null;
  };

  const upload = methods.handleSubmit(async ({ category, title, takenOn }) => {
    setUploading(true);
    try {
      const fields = { file, petId, ...(clrId ? { clrId } : {}), category, title: title.trim(), takenOn };
      const { data } = await uploadAttachmentAPI(fields, idempotencyKey.current);
      showSuccess(data.message);
      discardFile();
      methods.reset(EMPTY_FORM);
      await onUploaded();
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo subir el archivo.'));
    } finally {
      setUploading(false);
    }
  });

  return (
    <FormProvider {...methods}>
      <Stack spacing={1.5}>
        <Typography variant="h5" component="h3">
          Subir un archivo
        </Typography>
        <Alert severity="warning">{PRIVACY_WARNING}</Alert>
        {file ? (
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }} useFlexGap>
            <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>
              {file.name} · {fFileSize(file.size)}
            </Typography>
            <Button size="small" onClick={discardFile} disabled={uploading} sx={{ minHeight: 44 }}>
              Quitar
            </Button>
          </Stack>
        ) : (
          <FileDropzone onFile={chooseFile} prepareFile={prepareFile} disabled={uploading} />
        )}
        <RadioGroupField name="category" label="Categoría" options={CATEGORY_OPTIONS} rules={{ required: 'Elige la categoría.' }} />
        <Grid container spacing={2}>
          <Grid size={{ xs: 12, md: 7 }}>
            <TextInput name="title" label="Título (opcional)" maxLength={TITLE_MAX} />
          </Grid>
          <Grid size={{ xs: 12, md: 5 }}>
            <DateField name="takenOn" label="Fecha del examen o de la foto" disableFuture />
          </Grid>
        </Grid>
        <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
          <Button variant="contained" onClick={upload} disabled={!file || uploading} sx={{ minHeight: 44 }}>
            {uploading ? 'Subiendo…' : 'Subir archivo'}
          </Button>
        </Box>
      </Stack>
    </FormProvider>
  );
}

UploadForm.propTypes = { petId: PropTypes.string.isRequired, clrId: PropTypes.string, onUploaded: PropTypes.func.isRequired };

/** Los cuatro estados del listado: primera carga, error sin datos, recarga atenuada y la galería (o vacío). */
function GalleryBody({ list, onRetry, gallery }) {
  if (!list.loaded && list.error) return <ErrorState message={list.error} onRetry={onRetry} />;
  if (!list.loaded) return <Spinner center />;
  return (
    <Box sx={{ position: 'relative' }}>
      {list.loading && <LinearProgress sx={{ position: 'absolute', top: -8, left: 0, right: 0 }} aria-label="Actualizando" />}
      <Box sx={{ opacity: list.loading ? 0.6 : 1 }}>
        <AttachmentGallery {...gallery} />
      </Box>
    </Box>
  );
}

GalleryBody.propTypes = { list: PropTypes.object.isRequired, onRetry: PropTypes.func.isRequired, gallery: PropTypes.object.isRequired };

export default function AttachmentsSection({ petId, clrId = null, title = 'Adjuntos', reloadKey = 0, onChanged }) {
  const canDo = useCanDo();
  const canView = canDo('clinical.attachments.view');
  const canUpload = canDo('clinical.attachments.upload');
  const canVoid = canDo('clinical.attachments.void');
  const isPetFiles = !clrId;
  const [list, setList] = useState({ items: [], loading: true, loaded: false, error: null });
  const [category, setCategory] = useState('');
  const [includeVoided, setIncludeVoided] = useState(false);
  const loaded = useRef(false);

  const load = useCallback(async () => {
    setList((current) => ({ ...current, loading: true }));
    try {
      const params = {
        petId,
        limit: LIMIT,
        ...(clrId ? { clrId } : {}),
        ...(category ? { category } : {}),
        ...(includeVoided ? { includeVoided: true } : {})
      };
      const { data } = await listAttachmentsAPI(params);
      loaded.current = true;
      setList({ items: data.results, loading: false, loaded: true, error: null });
    } catch (err) {
      const message = apiErrorMessage(err, 'No se pudieron cargar los adjuntos.');
      // Con datos previos se conservan y se avisa; sin datos, el estado de error con Reintentar.
      if (loaded.current) showError(message);
      setList((current) => ({ ...current, loading: false, error: message }));
    }
  }, [petId, clrId, category, includeVoided]);

  useEffect(() => {
    if (canView) load();
  }, [canView, load, reloadKey]);

  if (!canView) return null;

  const afterChange = async () => {
    await load();
    onChanged?.();
  };

  const voidItem = async (item, reason) => {
    try {
      const { data } = await voidAttachmentAPI(item.attId, reason);
      showSuccess(data.message);
      await afterChange();
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo anular el adjunto.'));
      throw err;
    }
  };

  const filtered = Boolean(category) || includeVoided;
  const gallery = {
    items: list.items,
    loadFile,
    onVoid: canVoid ? voidItem : undefined,
    categoryLabels: CATEGORY_LABELS,
    meta: isPetFiles ? recordLine : undefined,
    emptyTitle: filtered ? 'No hay archivos con ese filtro' : 'Todavía no hay archivos',
    emptyDescription: canUpload && !filtered ? 'Sube fotos, resultados de laboratorio o documentos.' : undefined
  };

  return (
    <SubCard title={title}>
      <Stack spacing={2}>
        {isPetFiles && (
          <FilesFilter
            category={category}
            onCategory={setCategory}
            includeVoided={includeVoided}
            onIncludeVoided={setIncludeVoided}
            canVoid={canVoid}
          />
        )}
        <GalleryBody list={list} onRetry={load} gallery={gallery} />
        {canUpload && <UploadForm petId={petId} clrId={clrId} onUploaded={afterChange} />}
      </Stack>
    </SubCard>
  );
}

AttachmentsSection.propTypes = {
  petId: PropTypes.string.isRequired,
  clrId: PropTypes.string,
  title: PropTypes.string,
  reloadKey: PropTypes.number,
  onChanged: PropTypes.func
};
