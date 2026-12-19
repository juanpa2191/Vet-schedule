import { beforeEach, describe, expect, it, vi } from 'vitest';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn() }));
vi.mock('api/services/httpCliente', () => ({ default: http }));

const { createMasterApi } = await import('api/services/masterApi');
const api = createMasterApi('/admin/breeds', { entity: 'breed', plural: 'breeds', idField: 'breId' });

describe('createMasterApi (DEC-021)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('arma las seis rutas de createMasterRouter con el id del catálogo', () => {
    api.pagination({ first: 0 });
    api.get('b-1');
    api.select({ speId: 's-1' });
    api.changeStatus('b-1', 2);
    api.remove('b-1');
    expect(http.post).toHaveBeenCalledWith('/admin/breeds/pagination_breeds', { first: 0 });
    expect(http.get).toHaveBeenCalledWith('/admin/breeds/get_breed', { params: { breId: 'b-1' } });
    expect(http.get).toHaveBeenCalledWith('/admin/breeds/get_breeds_select', { params: { speId: 's-1' } });
    expect(http.put).toHaveBeenCalledWith('/admin/breeds/change_status_breed', { breId: 'b-1', staId: 2 });
    expect(http.put).toHaveBeenCalledWith('/admin/breeds/delete_breed', { breId: 'b-1' });
  });

  it('guardar manda la clave de idempotencia en el encabezado solo si hay una (DEC-016)', () => {
    api.save({ name: 'Criollo' }, 'k-1');
    api.save({ breId: 'b-1', name: 'Criollo' }, null);
    expect(http.post.mock.calls[0][0]).toBe('/admin/breeds/save_breed');
    expect(JSON.stringify(http.post.mock.calls[0][2])).toContain('k-1');
    expect(JSON.stringify(http.post.mock.calls[1][2] ?? {})).not.toContain('k-1');
  });
});
