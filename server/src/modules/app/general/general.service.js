// Menú del sidebar armado en runtime desde tbl_pages y tbl_page_permissions (ARCHITECTURE, "Menú").
// Una página se ve si el usuario tiene efectivo alguno de los permisos que la hacen visible; un
// grupo, si tiene al menos una página visible.
import { prisma } from "../../../common/configs/prismaClient.js";
import { getEffectivePermissionIds } from "../../../common/services/effectivePermissions.service.js";

export const buildMenu = (pages, effective) => {
  const visibleItems = pages.filter(
    (page) => page.pag_type === "item" && page.tbl_page_permissions.some((link) => effective.has(link.per_id))
  );
  const toItem = (page) => ({ id: page.pag_id, title: page.pag_name, type: "item", url: page.pag_url, icon: page.pag_icon });

  return pages
    .filter((page) => page.pag_type === "group")
    .map((group) => ({
      id: group.pag_id,
      title: group.pag_name,
      type: "group",
      children: visibleItems.filter((item) => item.pag_parent === group.pag_id).map(toItem),
    }))
    .filter((group) => group.children.length > 0);
};

export const getMenu = async (user) => {
  const [pages, effective] = await Promise.all([
    prisma.tbl_pages.findMany({
      orderBy: [{ pag_order: "asc" }, { pag_id: "asc" }],
      select: {
        pag_id: true,
        pag_parent: true,
        pag_name: true,
        pag_url: true,
        pag_icon: true,
        pag_type: true,
        tbl_page_permissions: { select: { per_id: true } },
      },
    }),
    getEffectivePermissionIds(user),
  ]);
  return buildMenu(pages, effective);
};
