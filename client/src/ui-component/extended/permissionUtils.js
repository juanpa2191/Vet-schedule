/** Ids de los permisos del árbol que cumplen `predicate` (assigned, effective…). */
export const collectPermissionIds = (groups, predicate) =>
  new Set(
    groups
      .flatMap((group) => group.pages.flatMap((page) => page.permissions))
      .filter(predicate)
      .map((perm) => perm.perId)
  );
