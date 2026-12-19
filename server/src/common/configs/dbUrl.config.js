// Traduce DATABASE_URL (mysql://usuario:clave@host:puerto/base) a la configuración del driver
// mariadb. Lo usan el cliente de Prisma y el aprovisionamiento de desarrollo (DEC-037).

export const parseDatabaseUrl = (databaseUrl) => {
  let url;
  try {
    url = new URL(databaseUrl);
  } catch {
    throw new Error("DATABASE_URL no es una URL válida. Formato: mysql://usuario:clave@host:3306/base");
  }
  if (!["mysql:", "mariadb:"].includes(url.protocol)) {
    throw new Error("DATABASE_URL debe empezar por mysql://");
  }
  const database = decodeURIComponent(url.pathname.replace(/^\//, ""));
  if (!/^\w+$/.test(database)) {
    throw new Error("DATABASE_URL debe indicar el nombre de la base (solo letras, números y _).");
  }
  const config = {
    host: url.hostname || "localhost",
    port: Number(url.port) || 3306,
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database,
  };
  // MySQL 8+ autentica con caching_sha2_password: sin TLS, el driver necesita pedir la clave
  // pública al servidor. Se activa solo si la URL lo dice (?allowPublicKeyRetrieval=true);
  // en producción, preferir TLS (?ssl=true).
  if (url.searchParams.get("allowPublicKeyRetrieval") === "true") {
    config.allowPublicKeyRetrieval = true;
  }
  if (url.searchParams.get("ssl") === "true") {
    config.ssl = { rejectUnauthorized: true };
  }
  return config;
};
