// Puerto de WhatsApp de la bandeja (ADR-0023, decisiones 2 y 10). Cada proveedor es un adaptador con:
//   send(message, account) → { status: "ACCEPTED", providerId, state? } | { status: "REJECTED", message };
//     lanza si el servicio no responde. `state` opcional: "DELIVERED" si el proveedor ya confirma la
//     entrega (el simulado); si no, el saliente queda SENT y el webhook lo avanza. message: { cmsId, to (E.164), type ("TEXT" | "TEMPLATE"), text, template? }.
//   downloadMedia(mediaId, account) → { buffer, mime }; lanza si no se pudo.
// account: { phoneNumberId, wabaId, credentials (descifradas) }. El adaptador real de Meta (o de un
// intermediario) se agrega aquí cuando Juan elija el proveedor (preguntas A a D del ADR); el valor de
// tbl_whatsapp_accounts.wac_provider lo nombra. Sin dependencias: fetch y crypto de Node (decisión 11).
import { SIMULATED, simulatedWhatsapp } from "./simulatedWhatsapp.js";

const PROVIDERS = Object.freeze({ [SIMULATED]: simulatedWhatsapp });

export const WHATSAPP_PROVIDER_NAMES = Object.freeze(Object.keys(PROVIDERS));

/** Adaptador del proveedor, o null si no está registrado. */
export const whatsappProviderFor = (name) => PROVIDERS[name] ?? null;

/** Opciones para la sección WhatsApp de Datos de la clínica. */
export const whatsappProviderOptions = () => WHATSAPP_PROVIDER_NAMES.map((name) => ({ value: name, label: PROVIDERS[name].label }));
