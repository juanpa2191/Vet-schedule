// Puerto de envío de los recordatorios (ADR-0018, decisión 9): cada proveedor es un adaptador con
// send(message, credentials) → { status: "ACCEPTED", providerRef } | { status: "REJECTED", message }, que
// lanza si el servicio no responde. Los reales se agregan aquí cuando Juan elija el canal y el proveedor
// (ficha 11.27); el valor de tbl_reminder_settings.rst_provider lo nombra.
import { SIMULATED, simulatedChannel } from "./simulatedChannel.js";

const PROVIDERS = Object.freeze({ [SIMULATED]: simulatedChannel });

export const PROVIDER_NAMES = Object.freeze(Object.keys(PROVIDERS));

/** Adaptador del proveedor, o null si no está registrado. */
export const channelProviderFor = (name) => PROVIDERS[name] ?? null;

/** Opciones para la pantalla de configuración. */
export const channelProviderOptions = () => PROVIDER_NAMES.map((name) => ({ value: name, label: PROVIDERS[name].label }));
