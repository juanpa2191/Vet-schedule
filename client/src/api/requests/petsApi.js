// Una función por endpoint de /api/clinical/pets (ADR-0008). La clínica sale de la sesión (DEC-005).
import httpCliente from 'api/services/httpCliente';
import { idempotencyConfig } from 'utils/idempotency';
import { multipartConfig, toFormData } from 'api/requests/attachmentsApi';

const BASE = '/clinical/pets';

export const paginationPetsAPI = (params) => httpCliente.post(`${BASE}/pagination_pets`, params);
export const getPetAPI = (petId) => httpCliente.get(`${BASE}/get_pet`, { params: { petId } });
export const savePetAPI = (params, idempotencyKey) => httpCliente.post(`${BASE}/save_pet`, params, idempotencyConfig(idempotencyKey));
export const setDeceasedPetAPI = (petId, deceasedAt) => httpCliente.put(`${BASE}/set_deceased_pet`, { petId, deceasedAt });
export const changeStatusPetAPI = (petId, staId) => httpCliente.put(`${BASE}/change_status_pet`, { petId, staId });
export const deletePetAPI = (petId) => httpCliente.put(`${BASE}/delete_pet`, { petId });
/** Foto de la mascota (ADR-0020, decisión 9): multipart con la imagen ya reducida; anula la anterior. */
export const savePetPhotoAPI = (petId, file, idempotencyKey) =>
  httpCliente.put(`${BASE}/save_pet_photo`, toFormData({ petId }, file), multipartConfig(idempotencyKey));
/** La foto vigente como Blob (404 sin foto). */
export const getPetPhotoAPI = (petId) => httpCliente.get(`${BASE}/get_pet_photo`, { params: { petId }, responseType: 'blob' });

/** Lo que MasterPage necesita para listar, cambiar estado y eliminar (DEC-021). */
export const petsListApi = Object.freeze({
  pagination: paginationPetsAPI,
  changeStatus: changeStatusPetAPI,
  remove: deletePetAPI
});
