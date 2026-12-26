// Presentación de la bandeja de WhatsApp (ADR-0023): nombre a mostrar, hora del mensaje y autor.
import { describe, expect, it } from 'vitest';
import { conversationTitle, messageTime, outboundAuthor } from 'views/clinical/conversations/conversationsTerms';

describe('conversationsTerms', () => {
  it('muestra el propietario, si no el nombre de WhatsApp, si no el número', () => {
    expect(conversationTitle({ ownerName: 'Olga Ruiz', contactName: 'Olguita', contact: '+573001112233' })).toBe('Olga Ruiz');
    expect(conversationTitle({ ownerName: null, contactName: 'Olguita', contact: '+573001112233' })).toBe('Olguita');
    expect(conversationTitle({ ownerName: null, contactName: null, contact: '+573001112233' })).toBe('+573001112233');
  });

  it('la hora sola si el mensaje es de hoy; si no, fecha y hora', () => {
    const now = new Date(2026, 11, 26, 18, 0);
    expect(messageTime(new Date(2026, 11, 26, 9, 5), now)).toBe('09:05');
    expect(messageTime(new Date(2026, 11, 24, 9, 5), now)).toBe('24 dic 2026 09:05');
    expect(messageTime(null, now)).toBe('');
  });

  it('el autor de un saliente: el celular, un recordatorio o la persona del equipo', () => {
    expect(outboundAuthor({ fromPhone: true, authorName: null })).toBe('Desde el celular');
    expect(outboundAuthor({ fromPhone: false, remId: 'r-1', authorName: null })).toBe('Recordatorio');
    expect(outboundAuthor({ fromPhone: false, remId: null, authorName: 'Vera Vet' })).toBe('Vera Vet');
  });
});
