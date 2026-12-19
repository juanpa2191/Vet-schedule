// Permiso efectivo = (permisos del perfil ∪ excepciones que conceden) − excepciones que niegan
// (ADR-0003, DEC-026). Se resuelve desde la BD en cada petición: un cambio de perfil llega de
// inmediato a todos sus usuarios. Nadie lee tbl_user_permissions por su cuenta para decidir.
import { prisma } from "../configs/prismaClient.js";

/** Combina el conjunto del perfil con las excepciones del usuario. Función pura. */
export const combineEffective = (profilePermIds, exceptions) => {
  const effective = new Set(profilePermIds);
  for (const { per_id: perId, usp_granted: granted } of exceptions) {
    if (Number(granted) === 1) effective.add(perId);
    else effective.delete(perId);
  }
  return effective;
};

/** Ids de permiso efectivos del usuario. `client` permite leer dentro de una transacción. */
export const getEffectivePermissionIds = async ({ useId, proId }, client = prisma) => {
  const [profilePerms, exceptions] = await Promise.all([
    client.tbl_profile_permissions.findMany({ where: { pro_id: proId }, select: { per_id: true } }),
    client.tbl_user_permissions.findMany({ where: { use_id: useId }, select: { per_id: true, usp_granted: true } }),
  ]);
  return combineEffective(
    profilePerms.map((row) => row.per_id),
    exceptions
  );
};

/** ¿Tiene alguno de los permisos pedidos? Una lista vacía no concede nada. */
export const hasEffectivePermission = async (user, perIds, client = prisma) => {
  const wanted = (Array.isArray(perIds) ? perIds : [perIds]).filter((id) => Number.isInteger(id));
  if (wanted.length === 0) return false;
  const effective = await getEffectivePermissionIds(user, client);
  return wanted.some((perId) => effective.has(perId));
};
