// Mensaje de cada índice UNIQUE para el 409 (DEC-036). Cada módulo declara los suyos en
// <módulo>.uniques.js; modules/main.uniques.js los reúne. Aquí quedan las piezas comunes.

/** Forma de un <módulo>.uniques.js: mensajes para lo que el usuario escribe, internos con mensaje genérico. */
export const defineUniques = ({ messages = {}, internal = [] }) => Object.freeze({ messages, internal });

/** Índices de tablas que no pertenecen a un módulo (catálogo de estados, control de migraciones). */
export const CORE_UNIQUES = defineUniques({
  internal: ["uq_status_key", "uq_schema_migrations_name"],
});

export const GENERIC_DUPLICATE_MESSAGE = "El registro ya existe o la operación ya se procesó.";

/** Junta las declaraciones; un índice declarado dos veces es un error de arranque. */
export const mergeUniques = (...declarations) => {
  const messages = {};
  const internal = [];
  const seen = new Set();
  for (const declaration of declarations) {
    for (const name of [...Object.keys(declaration.messages), ...declaration.internal]) {
      if (seen.has(name)) throw new Error(`Índice UNIQUE declarado dos veces: ${name}`);
      seen.add(name);
    }
    Object.assign(messages, declaration.messages);
    internal.push(...declaration.internal);
  }
  return Object.freeze({ messages: Object.freeze(messages), internal: Object.freeze(internal) });
};

export const duplicateMessageFor = (messages, constraintName) => messages[constraintName] ?? GENERIC_DUPLICATE_MESSAGE;
