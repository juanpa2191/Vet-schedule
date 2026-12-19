// Estados de visibilidad por clave simbólica (DEC-025). Única fuente en el servidor: ninguna
// consulta, validador ni pantalla escribe el número. server.js verifica este catálogo contra
// tbl_status al arrancar y sale si difiere.

export const STATUS = Object.freeze({
  ACTIVE: Object.freeze({ id: 1, key: "ACTIVE", name: "Activo" }),
  INACTIVE: Object.freeze({ id: 2, key: "INACTIVE", name: "Inactivo" }),
  DELETED: Object.freeze({ id: 3, key: "DELETED", name: "Eliminado" }),
});

export const STATUS_IDS = Object.freeze({
  ACTIVE: STATUS.ACTIVE.id,
  INACTIVE: STATUS.INACTIVE.id,
  DELETED: STATUS.DELETED.id,
});

export const ACTIVE_STATUS = STATUS_IDS.ACTIVE;
export const INACTIVE_STATUS = STATUS_IDS.INACTIVE;
export const DELETED_STATUS = STATUS_IDS.DELETED;

/** Lo único que acepta un change_status: eliminar va solo por su endpoint. */
export const EDITABLE_STATUS_VALUES = Object.freeze([ACTIVE_STATUS, INACTIVE_STATUS]);

export const STATUS_NAMES = Object.freeze(Object.fromEntries(Object.values(STATUS).map((s) => [s.id, s.name])));

/** Compara el catálogo de la BD con las constantes. Devuelve la lista de diferencias (vacía si coincide). */
export const diffStatusCatalog = (rows) => {
  const byKey = new Map(rows.map((row) => [row.sta_key, row.sta_id]));
  return Object.values(STATUS)
    .filter((status) => byKey.get(status.key) !== status.id)
    .map((status) => `${status.key}: esperado id ${status.id}, en la BD ${byKey.get(status.key) ?? "no existe"}`);
};
