// Una función por endpoint de /api/clinical/pets (ADR-0008). La clínica sale de la sesión (DEC-005).
import httpCliente from 'api/services/httpCliente';
import { idempotencyConfig } from 'utils/idempotency';

const BASE = '/clinical/pets';

export const paginationPetsAPI = (params) => httpCliente.post(`${BASE}/pagination_pets`, params);
export const getPetAPI = (petId) => httpCliente.get(`${BASE}/get_pet`, { params: { petId } });
export const savePetAPI = (params, idempotencyKey) => httpCliente.post(`${BASE}/save_pet`, params, idempotencyConfig(idempotencyKey));
export const setDeceasedPetAPI = (petId, deceasedAt) => httpCliente.put(`${BASE}/set_deceased_pet`, { petId, deceasedAt });
export const changeStatusPetAPI = (petId, staId) => httpCliente.put(`${BASE}/change_status_pet`, { petId, staId });
export const deletePetAPI = (petId) => httpCliente.put(`${BASE}/delete_pet`, { petId });

/** Lo que MasterPage necesita para listar, cambiar estado y eliminar (DEC-021). */
export const petsListApi = Object.freeze({
  pagination: paginationPetsAPI,
  changeStatus: changeStatusPetAPI,
  remove: deletePetAPI
});
