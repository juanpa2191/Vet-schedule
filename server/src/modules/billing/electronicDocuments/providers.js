// Registro de proveedores tecnológicos de factura electrónica (ADR-0017, decisión 11). Cada proveedor
// es un adaptador con testConnection(credentials) y emit(document, credentials). El real se agrega
// aquí cuando Juan lo elija (ficha 10.25); el valor de tbl_billing_settings.bst_provider lo nombra.
import { SIMULATED, simulatedAdapter } from "./simulatedProvider.js";

const PROVIDERS = Object.freeze({ [SIMULATED]: simulatedAdapter });

export const PROVIDER_NAMES = Object.freeze(Object.keys(PROVIDERS));

/** Adaptador del proveedor, o null si no está registrado. */
export const providerFor = (name) => PROVIDERS[name] ?? null;

/** Opciones para la pantalla de configuración. */
export const providerOptions = () => PROVIDER_NAMES.map((name) => ({ value: name, label: PROVIDERS[name].label }));
