// Valor de un calendario mientras se escribe (ui-component/forms). El formulario guarda texto
// ("AAAA-MM-DD", ISO o 'invalid'), pero el calendario necesita recibir de vuelta la MISMA fecha que
// entregó, aunque esté a medio escribir: si recibe null, borra lo que el usuario lleva escrito.
// El borrador se usa mientras corresponde a lo guardado; si el formulario cambia por otro lado
// (reset, "Limpiar", otro valor), manda lo guardado.
import { useState } from 'react';

/**
 * @param {string|null} stored    Lo que guarda el formulario.
 * @param {(date: Date|null) => string|null} toStored  Cómo el campo convierte la fecha en lo guardado.
 * @param {(text: string) => Date|null} parse  Lo guardado → fecha para mostrar.
 * @returns {[Date|null, (date: Date|null) => void]}  Valor para el calendario y función para recordar el borrador.
 */
export default function useDateDraft(stored, toStored, parse) {
  const [draft, setDraft] = useState(undefined);
  const same = (a, b) => (a || null) === (b || null);
  if (draft !== undefined && same(toStored(draft), stored)) return [draft, setDraft];
  return [stored === 'invalid' ? null : parse(stored), setDraft];
}
