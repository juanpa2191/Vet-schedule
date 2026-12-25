// Reglas puras de los productos del inventario (ADR-0016, decisiones 2 y 3), sin BD.

/** Tipos de producto (ck_products_type). */
export const PRODUCT_TYPES = Object.freeze({
  MEDICATION: "MEDICATION",
  VACCINE: "VACCINE",
  MEDICAL_SUPPLY: "MEDICAL_SUPPLY",
  RETAIL: "RETAIL",
});

/** Unidades (ck_products_unit): todo entra y sale en la unidad del producto, sin conversión. */
export const PRODUCT_UNITS = Object.freeze(["UNIT", "TABLET", "CAPSULE", "ML", "BOTTLE", "AMPOULE", "DOSE", "SACHET", "BOX", "G", "KG"]);

/** Unidad en plural para los mensajes ("El lote L-1 tiene 0,5 tabletas"). */
export const UNIT_PLURALS = Object.freeze({
  UNIT: "unidades",
  TABLET: "tabletas",
  CAPSULE: "cápsulas",
  ML: "ml",
  BOTTLE: "frascos",
  AMPOULE: "ampollas",
  DOSE: "dosis",
  SACHET: "sobres",
  BOX: "cajas",
  G: "g",
  KG: "kg",
});

/** Por defecto manejan lotes los medicamentos, las vacunas y los insumos; los de venta no (decisión aprobada 5). */
export const defaultTracksLots = (type) => type !== PRODUCT_TYPES.RETAIL;

/** Campos del producto: nombre en la API, columna y tipo. */
export const PRODUCT_FIELDS = Object.freeze([
  { field: "name", column: "prd_name", type: "text", max: 120, label: "El nombre" },
  { field: "type", column: "prd_type", type: "code", label: "El tipo" },
  { field: "unit", column: "prd_unit", type: "code", label: "La unidad" },
  { field: "presentation", column: "prd_presentation", type: "text", max: 80, label: "La presentación" },
  { field: "brand", column: "prd_brand", type: "text", max: 80, label: "El laboratorio o la marca" },
  { field: "code", column: "prd_code", type: "text", max: 40, label: "El código" },
  { field: "minStock", column: "prd_min_stock", type: "quantity", label: "El stock mínimo" },
  { field: "salePrice", column: "prd_sale_price", type: "money", label: "El precio de venta" },
  { field: "vat", column: "prd_vat", type: "code", label: "El IVA" },
  { field: "vaccineId", column: "vcn_id", type: "id", label: "La vacuna del catálogo" },
]);

/** Campos que van a la bitácora (ADR-0016, "Auditoría"). */
export const AUDITED_FIELDS = Object.freeze([
  "prd_name",
  "prd_type",
  "prd_unit",
  "prd_presentation",
  "prd_brand",
  "prd_code",
  "prd_tracks_lots",
  "prd_min_stock",
  "prd_sale_price",
  "prd_vat",
  "vcn_id",
  "sta_id",
]);

/** Etiqueta del selector: "Amoxicilina · 500 mg · TABLET". */
export const productLabel = (row) => [row.prd_name, row.prd_presentation].filter(Boolean).join(" · ");
