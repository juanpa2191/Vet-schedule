// Foto de perfil de la mascota en su ficha (ADR-0020, decisión 9): la muestra grande y, con el permiso
// de editar mascotas (212), deja agregarla o cambiarla. La imagen se reduce en el navegador a 800 px en
// JPEG (sin EXIF) antes de subirla; el servidor anula la foto anterior en la misma operación.
import PropTypes from 'prop-types';
import { useRef, useState } from 'react';
import { Button, Stack } from '@mui/material';
import { savePetPhotoAPI } from 'api/requests/petsApi';
import useCanDo from 'hooks/useCanDo';
import { ATTACHMENT_MAX_BYTES } from 'ui-component/forms/FileDropzone';
import { newIdempotencyKey } from 'utils/idempotency';
import { resizeImage } from 'utils/resizeImage';
import { apiErrorMessage, showError, showSuccess } from 'services/ToastService';
import { PET_PHOTO_SIDE } from 'views/clinical/attachments/attachmentsTerms';
import PetAvatar from './PetAvatar';

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export default function PetPhoto({ pet, onSaved }) {
  const canDo = useCanDo();
  const input = useRef(null);
  const [saving, setSaving] = useState(false);
  const canEdit = canDo('clinical.pets.edit');

  const save = async (original) => {
    setSaving(true);
    try {
      const file = await resizeImage(original, { maxSide: PET_PHOTO_SIDE });
      if (file.type && !IMAGE_TYPES.includes(file.type)) {
        showError('La foto debe ser JPEG, PNG o WebP.');
        return;
      }
      if (file.size > ATTACHMENT_MAX_BYTES) {
        showError('El archivo pesa más de 10 MB.');
        return;
      }
      const { data } = await savePetPhotoAPI(pet.petId, file, newIdempotencyKey());
      showSuccess(data.message);
      onSaved?.();
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo guardar la foto.'));
    } finally {
      setSaving(false);
    }
  };

  let buttonText = pet.photoAttId ? 'Cambiar foto' : 'Agregar foto';
  if (saving) buttonText = 'Guardando…';

  return (
    <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
      <PetAvatar petId={pet.petId} photoAttId={pet.photoAttId} name={pet.name} size="xlarge" />
      {canEdit && (
        <>
          <Button variant="outlined" onClick={() => input.current?.click()} disabled={saving} sx={{ minHeight: 44 }}>
            {buttonText}
          </Button>
          <input
            ref={input}
            type="file"
            hidden
            accept="image/*"
            aria-label="Foto de la mascota"
            onChange={(event) => {
              const [chosen] = event.target.files ?? [];
              event.target.value = '';
              if (chosen) save(chosen);
            }}
          />
        </>
      )}
    </Stack>
  );
}

PetPhoto.propTypes = {
  pet: PropTypes.shape({ petId: PropTypes.string.isRequired, photoAttId: PropTypes.string, name: PropTypes.string }).isRequired,
  onSaved: PropTypes.func
};
