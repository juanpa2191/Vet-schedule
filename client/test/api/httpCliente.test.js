// httpCliente (DEC-002): la renovación de la sesión manda un cuerpo JSON que express.json acepta.
// Con `null`, axios enviaba el texto "null" (la instancia fija Content-Type JSON) y el servidor
// respondía 400 sin leer la cookie: la sesión se perdía al vencer el token de acceso (15 minutos).
import { afterEach, describe, expect, it } from 'vitest';
import httpCliente, { refreshSession } from 'api/services/httpCliente';

const originalAdapter = httpCliente.defaults.adapter;

afterEach(() => {
  httpCliente.defaults.adapter = originalAdapter;
});

const capture = (respond) => {
  const sent = [];
  httpCliente.defaults.adapter = async (config) => {
    sent.push(config);
    const result = respond(config, sent.length);
    if (result.status >= 400) {
      const error = new Error(`HTTP ${result.status}`);
      Object.assign(error, { config, response: { ...result, config, headers: {}, statusText: '' } });
      throw error;
    }
    return { data: result.data ?? {}, status: result.status, statusText: 'OK', headers: {}, config };
  };
  return sent;
};

describe('httpCliente', () => {
  it('la renovación manda un objeto JSON, nunca el texto "null"', async () => {
    const sent = capture(() => ({ status: 200 }));
    await refreshSession();
    expect(sent).toHaveLength(1);
    expect(sent[0].url).toBe('/auth/refresh');
    expect(sent[0].data).not.toBe('null');
    expect(JSON.parse(sent[0].data)).toEqual({});
  });

  it('un 401 renueva la sesión una vez y repite la petición', async () => {
    const sent = capture((config, n) => (n === 1 ? { status: 401 } : { status: 200, data: { ok: config.url } }));
    const { data } = await httpCliente.get('/clinical/owners/get_owner');
    expect(sent.map((config) => config.url)).toEqual(['/clinical/owners/get_owner', '/auth/refresh', '/clinical/owners/get_owner']);
    expect(JSON.parse(sent[1].data)).toEqual({});
    expect(data).toEqual({ ok: '/clinical/owners/get_owner' });
  });
});
