// Carga del inventario inicial desde Excel (fase 11, bloque C): 1) descargar la plantilla, 2) subir el
// archivo y revisar la vista previa con los errores fila por fila, 3) confirmar. Todo o nada: con un
// error no se guarda ninguna fila. Solo el Administrador (inventory.entries.import).
import PropTypes from 'prop-types';
import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { Alert, Box, Button, List, ListItem, ListItemText, Stack, Typography } from '@mui/material';
import DownloadIcon from '@mui/icons-material/Download';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import { confirmImportAPI, getImportTemplateAPI, previewImportAPI } from 'api/requests/stockMovementsApi';
import BaseDialog from 'ui-component/extended/BaseDialog';
import { blobErrorMessage, downloadBlob } from 'utils/download';
import { fDateOnly } from 'utils/formatDate';
import { newIdempotencyKey } from 'utils/idempotency';
import { errorsHeadline, importErrorText } from '../../inventoryTerms';
import { apiErrorMessage, showError, showSuccess } from 'services/ToastService';

const MAX_BYTES = 700 * 1024;

const readAsDataUrl = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });


const ImportDialog = forwardRef(function ImportDialog({ onSaved }, ref) {
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [errors, setErrors] = useState([]);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef(null);
  const key = useRef(null);

  useImperativeHandle(ref, () => ({
    open() {
      setFile(null);
      setPreview(null);
      setErrors([]);
      key.current = newIdempotencyKey();
      setOpen(true);
    }
  }));

  const downloadTemplate = async () => {
    try {
      const { data } = await getImportTemplateAPI();
      downloadBlob(data, 'plantilla-inventario.xlsx');
    } catch (err) {
      showError(await blobErrorMessage(err, 'No se pudo descargar la plantilla.'));
    }
  };

  const onFile = async (event) => {
    const chosen = event.target.files?.[0];
    event.target.value = '';
    if (!chosen) return;
    setPreview(null);
    setErrors([]);
    if (!chosen.name.toLowerCase().endsWith('.xlsx')) {
      showError('Sube un archivo de Excel .xlsx.');
      return;
    }
    if (chosen.size > MAX_BYTES) {
      showError('El archivo pesa más de 700 KB. Divídelo en dos y cárgalos por separado.');
      return;
    }
    setBusy(true);
    try {
      const content = await readAsDataUrl(chosen);
      const { data } = await previewImportAPI(content);
      setFile({ name: chosen.name, content });
      setPreview(data);
      setErrors(data.errors);
      key.current = newIdempotencyKey();
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo leer el archivo.'));
    } finally {
      setBusy(false);
    }
  };

  const confirm = async () => {
    setBusy(true);
    try {
      const { data } = await confirmImportAPI(file.content, file.name, key.current);
      showSuccess(data.message);
      setOpen(false);
      onSaved();
    } catch (err) {
      setErrors(err?.response?.data?.data?.errors ?? []);
      showError(apiErrorMessage(err, 'No se pudo cargar el inventario.'));
    } finally {
      setBusy(false);
    }
  };

  const canConfirm = Boolean(preview && file && preview.errorCount === 0 && errors.length === 0);
  const summary = preview?.summary;

  return (
    <BaseDialog
      open={open}
      title="Cargar inventario desde Excel"
      onClose={() => setOpen(false)}
      onSubmit={(event) => {
        event.preventDefault();
        if (canConfirm) confirm();
      }}
      saving={busy}
      submitText="Cargar inventario"
      hideSubmit={!canConfirm}
      maxWidth="md"
      fullScreenOnMobile
    >
      <Stack spacing={3}>
        <Stack spacing={1}>
          <Typography variant="h5">1. Descarga la plantilla</Typography>
          <Typography variant="body2" color="text.secondary">
            Una fila por lote. Tipo, Unidad, IVA y Vacuna se eligen de la lista de cada celda. Las instrucciones están en la hoja
            &quot;Instrucciones&quot;.
          </Typography>
          <Button variant="outlined" startIcon={<DownloadIcon />} onClick={downloadTemplate} sx={{ alignSelf: { sm: 'flex-start' }, minHeight: 44 }}>
            Descargar plantilla
          </Button>
        </Stack>
        <Stack spacing={1}>
          <Typography variant="h5">2. Sube el archivo y revisa</Typography>
          <Typography variant="body2" color="text.secondary">
            Hasta 1.000 filas y 700 KB. Antes de guardar ves qué se va a cargar y los errores fila por fila.
          </Typography>
          <Button
            variant="outlined"
            startIcon={<UploadFileIcon />}
            onClick={() => inputRef.current.click()}
            disabled={busy}
            sx={{ alignSelf: { sm: 'flex-start' }, minHeight: 44 }}
          >
            {file ? 'Subir otro archivo' : 'Subir archivo'}
          </Button>
          <input
            ref={inputRef}
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            hidden
            onChange={onFile}
            aria-label="Archivo de Excel del inventario"
          />
          {file && (
            <Typography variant="body2" color="text.secondary">
              Archivo: {file.name}
            </Typography>
          )}
        </Stack>
        {summary && (
          <Stack spacing={1.5} data-testid="import-preview">
            <Typography variant="h5">3. Confirma</Typography>
            <Typography variant="body1">
              {summary.rows} {summary.rows === 1 ? 'lote' : 'lotes'} · {summary.newProducts} {summary.newProducts === 1 ? 'producto nuevo' : 'productos nuevos'} ·{' '}
              {summary.existingProducts} {summary.existingProducts === 1 ? 'producto existente' : 'productos existentes'} · {summary.units} unidades
            </Typography>
            {errors.length > 0 ? (
              <Alert severity="error">{errorsHeadline(Math.max(preview.errorCount, errors.length), errors.length)}</Alert>
            ) : (
              <Alert severity="success">Todo listo. Los productos que ya existen no cambian: solo reciben su stock.</Alert>
            )}
            {errors.length > 0 && (
              <List dense disablePadding aria-label="Errores del archivo">
                {errors.map((error) => (
                  <ListItem key={`${error.row}-${error.column}-${error.message}`} disableGutters>
                    <ListItemText primary={importErrorText(error)} slotProps={{ primary: { color: 'error' } }} />
                  </ListItem>
                ))}
              </List>
            )}
            {preview.warnings.length > 0 && (
              <Alert severity="warning">
                {preview.warnings.map((warning) => importErrorText(warning)).join(' · ')}
              </Alert>
            )}
            {errors.length === 0 && (
              <Box sx={{ maxHeight: 280, overflowY: 'auto' }}>
                <List dense disablePadding aria-label="Lotes a cargar">
                  {preview.lines.map((line) => (
                    <ListItem key={line.row} divider disableGutters>
                      <ListItemText
                        primary={`${[line.name, line.presentation].filter(Boolean).join(' · ')} · ${line.quantity}`}
                        secondary={[
                          line.isNew ? 'Producto nuevo' : 'Ya existe',
                          line.lotNumber ? `lote ${line.lotNumber}` : null,
                          line.expiryDate ? `vence ${fDateOnly(line.expiryDate)}` : null
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      />
                    </ListItem>
                  ))}
                </List>
              </Box>
            )}
          </Stack>
        )}
      </Stack>
    </BaseDialog>
  );
});

ImportDialog.propTypes = { onSaved: PropTypes.func.isRequired };

export default ImportDialog;
