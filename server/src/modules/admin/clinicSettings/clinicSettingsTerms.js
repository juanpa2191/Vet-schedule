// Reglas puras de los datos de la clínica, sin BD (ADR-0005).

const TIMEZONES = new Set([...Intl.supportedValuesOf("timeZone"), "UTC"]);

/** Zona horaria IANA conocida por el servidor (America/Bogota, UTC…). */
export const isValidTimezone = (value) => TIMEZONES.has(String(value ?? ""));
