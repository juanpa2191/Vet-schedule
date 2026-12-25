// Foto de la mascota en un avatar (ADR-0020, decisión 9): con `photoAttId` la pide con la sesión
// (get_pet_photo, useAuthorizedFile); sin foto, o mientras carga, la inicial del nombre. La clave incluye
// el id del adjunto, así una foto nueva se vuelve a pedir. La usan el listado, la ficha y la sala de espera.
import PropTypes from 'prop-types';
import { useCallback } from 'react';
import { getPetPhotoAPI } from 'api/requests/petsApi';
import useAuthorizedFile from 'hooks/useAuthorizedFile';
import UserAvatar from 'ui-component/display/UserAvatar';

export default function PetAvatar({ petId, photoAttId = null, name = '', size = 'medium' }) {
  const fetchPhoto = useCallback(() => getPetPhotoAPI(petId), [petId]);
  const { url } = useAuthorizedFile(photoAttId ? `${petId}:${photoAttId}` : null, fetchPhoto);
  return <UserAvatar name={name} size={size} src={url ?? undefined} />;
}

PetAvatar.propTypes = {
  petId: PropTypes.string.isRequired,
  photoAttId: PropTypes.string,
  name: PropTypes.string,
  size: PropTypes.oneOf(['small', 'medium', 'large', 'xlarge'])
};
