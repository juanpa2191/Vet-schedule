// Zona para subir un archivo (ADR-0020): se arrastra encima o se elige con el botón; en el celular el
// selector ofrece la cámara (accept con image/*). Un archivo a la vez. Valida en el cliente el tipo y el
// tamaño con los mensajes del servidor, que valida igual (por el contenido). `prepareFile` transforma
// el archivo antes de revisar el tamaño (por ejemplo, `resizeImage` para reducir una foto de 4 MB) y
// `onFile` recibe el archivo listo. Accesible por teclado: la zona es un botón (Enter o Espacio).
import PropTypes from 'prop-types';
import { useId, useRef, useState } from 'react';
import { Box, Stack, Typography } from '@mui/material';
import UploadFileIcon from '@mui/icons-material/UploadFile';

export const ATTACHMENT_TYPES = Object.freeze(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);
export const ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024;

const DEFAULT_MESSAGES = Object.freeze({
  type: 'Solo se aceptan fotos (JPEG, PNG, WebP) o PDF.',
  size: 'El archivo pesa más de 10 MB.',
  many: 'Sube un archivo a la vez.'
});

export default function FileDropzone({
  onFile,
  label = 'Arrastra un archivo o elige uno',
  description = 'Fotos (JPEG, PNG, WebP) o PDF, hasta 10 MB.',
  accept = 'image/*,application/pdf',
  types = ATTACHMENT_TYPES,
  maxBytes = ATTACHMENT_MAX_BYTES,
  typeMessage = DEFAULT_MESSAGES.type,
  sizeMessage = DEFAULT_MESSAGES.size,
  prepareFile,
  disabled = false,
  inputLabel = 'Archivo'
}) {
  const input = useRef(null);
  const descriptionId = useId();
  const errorId = useId();
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState(null);
  const [preparing, setPreparing] = useState(false);

  const accepts = async (files) => {
    if (!files?.length) return;
    if (files.length > 1) {
      setError(DEFAULT_MESSAGES.many);
      return;
    }
    const [original] = files;
    // Un tipo vacío (el navegador no lo reconoce) se deja pasar: el servidor lo revisa por el contenido.
    // Una foto que el navegador sí lee (por ejemplo HEIC en Safari) sale como JPEG de prepareFile.
    setPreparing(true);
    try {
      const file = prepareFile ? await prepareFile(original) : original;
      if (file.type && !types.includes(file.type)) {
        setError(typeMessage);
        return;
      }
      if (file.size > maxBytes) {
        setError(sizeMessage);
        return;
      }
      setError(null);
      onFile(file);
    } finally {
      setPreparing(false);
    }
  };

  let borderColor = 'divider';
  if (dragging) borderColor = 'primary.main';
  if (error) borderColor = 'error.main';

  const openPicker = () => {
    if (!disabled && !preparing) input.current?.click();
  };

  return (
    <Stack spacing={0.5}>
      <Box
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-disabled={disabled || undefined}
        aria-describedby={error ? `${descriptionId} ${errorId}` : descriptionId}
        onClick={openPicker}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            openPicker();
          }
        }}
        onDragOver={(event) => {
          event.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          if (!disabled) accepts(event.dataTransfer?.files);
        }}
        sx={(theme) => ({
          minHeight: 44,
          px: 2,
          py: { xs: 2, md: 3 },
          display: 'flex',
          flexDirection: { xs: 'row', sm: 'column' },
          alignItems: 'center',
          justifyContent: 'center',
          gap: 1.5,
          textAlign: { xs: 'left', sm: 'center' },
          border: '1px dashed',
          borderColor,
          borderRadius: 1,
          cursor: disabled ? 'default' : 'pointer',
          opacity: disabled ? 0.6 : 1,
          backgroundColor: dragging ? `rgba(${theme.vars.palette.primary.mainChannel} / 0.08)` : 'transparent',
          '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 2 }
        })}
      >
        <UploadFileIcon color="primary" aria-hidden />
        <Box>
          <Typography variant="subtitle1">{preparing ? 'Preparando el archivo…' : label}</Typography>
          <Typography id={descriptionId} variant="body2" color="text.secondary">
            {description}
          </Typography>
        </Box>
      </Box>
      <input
        ref={input}
        type="file"
        hidden
        accept={accept}
        aria-label={inputLabel}
        disabled={disabled}
        onChange={(event) => {
          const { files } = event.target;
          accepts(files ? [...files] : []);
          // Permite elegir el mismo archivo otra vez después de un error.
          event.target.value = '';
        }}
      />
      {error && (
        <Typography id={errorId} role="alert" variant="body2" color="error.main">
          {error}
        </Typography>
      )}
    </Stack>
  );
}

FileDropzone.propTypes = {
  onFile: PropTypes.func.isRequired,
  label: PropTypes.string,
  description: PropTypes.string,
  accept: PropTypes.string,
  types: PropTypes.arrayOf(PropTypes.string),
  maxBytes: PropTypes.number,
  typeMessage: PropTypes.string,
  sizeMessage: PropTypes.string,
  prepareFile: PropTypes.func,
  disabled: PropTypes.bool,
  inputLabel: PropTypes.string
};
