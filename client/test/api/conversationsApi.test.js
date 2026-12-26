// API de la bandeja (ADR-0023): enviar y la plantilla llevan el encabezado Idempotency-Key; los archivos
// de los mensajes se piden como Blob.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn() }));
vi.mock('api/services/httpCliente', () => ({ default: http }));

const api = await import('api/requests/conversationsApi');

describe('conversationsApi', () => {
  beforeEach(() => vi.clearAllMocks());

  it('send_message y send_resume_template mandan la clave en el encabezado', () => {
    api.sendMessageAPI({ cnvId: 'c-1', text: 'Hola' }, 'k-1');
    expect(http.post).toHaveBeenCalledWith(
      '/clinical/conversations/send_message',
      { cnvId: 'c-1', text: 'Hola' },
      { headers: { 'Idempotency-Key': 'k-1' } }
    );
    api.sendResumeTemplateAPI('c-1', 'k-2');
    expect(http.post).toHaveBeenCalledWith(
      '/clinical/conversations/send_resume_template',
      { cnvId: 'c-1' },
      { headers: { 'Idempotency-Key': 'k-2' } }
    );
  });

  it('el archivo de un mensaje llega como Blob, con descarga opcional', () => {
    api.getMessageFileAPI('m-1');
    expect(http.get).toHaveBeenCalledWith('/clinical/conversations/message_file', { params: { cmsId: 'm-1' }, responseType: 'blob' });
    api.getMessageFileAPI('m-1', { download: true });
    expect(http.get).toHaveBeenLastCalledWith('/clinical/conversations/message_file', {
      params: { cmsId: 'm-1', download: true },
      responseType: 'blob'
    });
  });
});
