// Renombra las relaciones de autoría que `npx prisma db pull` genera con nombres ilegibles
// (DATABASE_STANDARD, "Relación con Prisma"). Uso, desde server/: node ../engineering/tooling/prisma-rename-relations.mjs
//
// En el modelo de la tabla:  tbl_users_<tabla>_<pre>_create_byTotbl_users → created_by_user (relación "<Modelo>CreatedBy")
// En tbl_users (inversa):    <tabla>_<tabla>_<pre>_create_byTotbl_users  → <tabla>_created
// Igual para update/delete. Las demás relaciones con nombre generado se renombran a mano.
// También restaura el encabezado del archivo, que db pull borra.
import { readFileSync, writeFileSync } from "node:fs";

const FILE = process.argv[2] ?? "prisma/schema.prisma";
const HEADER = `// Generado por introspección (\`npx prisma db pull\`), nunca con prisma migrate (DATABASE_STANDARD, regla 2).
// Después de cada db pull se renombran a mano las relaciones de autoría (created_by_user / updated_by_user /
// deleted_by_user) y las demás relaciones con nombres generados. Script de referencia: engineering/tooling.
`;
const ACTIONS = { create: ["created_by_user", "created", "CreatedBy"], update: ["updated_by_user", "updated", "UpdatedBy"], delete: ["deleted_by_user", "deleted", "DeletedBy"] };
const pascal = (table) =>
  table
    .replace(/^tbl_/, "")
    .split("_")
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join("")
    .replace(/([^ie])s$/, "$1");

let schema = readFileSync(FILE, "utf8");
if (!schema.startsWith("// Generado por introspección")) schema = HEADER + "\n" + schema;

schema = schema.replace(/"(tbl_\w+?)_(\w{3})_(create|update|delete)_byTotbl_users"/g, (_m, table, _pre, action) => `"${pascal(table)}${ACTIONS[action][2]}"`);
schema = schema.replace(/(tbl_users_)?(tbl_\w+?)_(\w{3})_(create|update|delete)_byTotbl_users/g, (match, prefix, table, _pre, action) => {
  const [field, inverse] = ACTIONS[action];
  return prefix ? field : `${table}_${inverse}`;
});
// El nombre del campo inverso quedó duplicado en tbl_users ("tbl_x_tbl_x_created" → "tbl_x_created").
schema = schema.replace(/(tbl_\w+)_\1_(created|updated|deleted)/g, "$1_$2");

writeFileSync(FILE, schema);
console.log("Relaciones de autoría renombradas en", FILE);
