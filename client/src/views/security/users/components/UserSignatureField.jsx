// Firma del usuario (ADR-0005, decisión 5): sale en la fórmula médica. PNG o JPEG de hasta 200 KB.
// Se guarda al elegir el archivo, aparte del formulario del usuario; el servidor revisa el contenido.
import PropTypes from 'prop-types';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Box, Button, Stack, Typography } from '@mui/material';
import UploadIcon from '@mui/icons-material/Upload';
import { getUserSignatureAPI, saveUserSignatureAPI } from 'api/requests/usersApi';
import { apiErrorMessage, showError, showSuccess } from 'services/ToastService';

const MAX_BYTES = 200 * 1024;
const ACCEPTED = ['image/png', 'image/jpeg'];

const readAsDataUrl = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

export default function UserSignatureField({ useId }) {
  const inputRef = useRef(null);
  const [image, setImage] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await getUserSignatureAPI(useId);
      setImage(data.image);
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo cargar la firma.'));
    } finally {
      setLoading(false);
    }
  }, [useId]);

  useEffect(() => {
    load();
  }, [load]);

  const onFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!ACCEPTED.includes(file.type)) return showError('La firma debe ser una imagen PNG o JPEG.');
    if (file.size > MAX_BYTES) return showError('La firma admite hasta 200 KB.');
    setSaving(true);
    try {
      const { data } = await saveUserSignatureAPI(useId, await readAsDataUrl(file));
      showSuccess(data.message);
      await load();
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo guardar la firma.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Stack spacing={1}>
      <Typography variant="subtitle2">Firma para la fórmula médica</Typography>
      <Box
        sx={{
          minHeight: 88,
          border: 1,
          borderColor: 'divider',
          borderRadius: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          p: 1,
          bgcolor: 'background.default'
        }}
      >
        {loading && <Typography color="text.secondary">Cargando…</Typography>}
        {!loading && image && <Box component="img" src={image} alt="Firma del usuario" sx={{ maxHeight: 72, maxWidth: '100%' }} />}
        {!loading && !image && <Typography color="text.secondary">Sin firma cargada</Typography>}
      </Box>
      <input ref={inputRef} type="file" accept={ACCEPTED.join(',')} hidden onChange={onFile} aria-label="Archivo de la firma" />
      <Button
        variant="outlined"
        startIcon={<UploadIcon />}
        onClick={() => inputRef.current?.click()}
        disabled={loading || saving}
        sx={{ minHeight: 44, alignSelf: { xs: 'stretch', sm: 'flex-start' } }}
      >
        {image ? 'Reemplazar firma' : 'Cargar firma'}
      </Button>
      <Typography variant="caption" color="text.secondary">
        PNG o JPEG de hasta 200 KB, con fondo claro.
      </Typography>
    </Stack>
  );
}

UserSignatureField.propTypes = { useId: PropTypes.string.isRequired };
