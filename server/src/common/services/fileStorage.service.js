// Almacenamiento de archivos subidos (ADR-0020, decisión 3; DEC-049). Puerto único sobre la carpeta
// FILES_DIR con un adaptador de disco: ningún módulo usa `fs` sobre esa carpeta. Cambiar a un
// almacenamiento compatible con S3 es cambiar este archivo, no los módulos.
//
// - La clave la arma el servidor (`buildStorageKey`): `<cli_id>/<año>/<mes>/<att_id>`, sin extensión ni
//   nada que venga del usuario. Solo se aceptan claves de minúsculas, dígitos y guiones separados por
//   "/", y la ruta resuelta tiene que quedar dentro de FILES_DIR.
// - Guardar escribe un temporal en la misma carpeta y lo renombra: un archivo a medias nunca queda con
//   su nombre final.
import crypto from "node:crypto";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { ENV } from "../configs/env.config.js";

const KEY_SEGMENT = /^[a-z0-9][a-z0-9-]*$/;
const KEY_MAX_LENGTH = 200;
const TEMP_MARK = ".tmp-";

const invalidKey = () => new Error("Clave de almacenamiento inválida.");

/** Ruta absoluta de una clave, verificada dentro de FILES_DIR. Lanza si la clave no es válida. */
const resolveKey = (key) => {
  if (typeof key !== "string" || !key || key.length > KEY_MAX_LENGTH) throw invalidKey();
  const segments = key.split("/");
  if (segments.some((segment) => !KEY_SEGMENT.test(segment))) throw invalidKey();
  const root = path.resolve(ENV.filesDir);
  const full = path.resolve(root, ...segments);
  if (!full.startsWith(`${root}${path.sep}`)) throw invalidKey();
  return full;
};

const isMissing = (err) => err?.code === "ENOENT";

/** Clave interna de un adjunto: `<cli_id>/<yyyy>/<mm>/<att_id>`, con el mes en UTC. */
export const buildStorageKey = ({ cliId, attId, date = new Date() }) => {
  const year = String(date.getUTCFullYear());
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const key = [String(cliId).toLowerCase(), year, month, String(attId).toLowerCase()].join("/");
  resolveKey(key);
  return key;
};

/** Guarda el archivo: temporal en la misma carpeta y renombre al final. */
export const saveFile = async ({ key, buffer }) => {
  const full = resolveKey(key);
  await fsp.mkdir(path.dirname(full), { recursive: true, mode: 0o700 });
  const temp = `${full}${TEMP_MARK}${crypto.randomUUID()}`;
  try {
    await fsp.writeFile(temp, buffer, { flag: "wx", mode: 0o600 });
    await fsp.rename(temp, full);
  } catch (err) {
    await fsp.rm(temp, { force: true }).catch(() => {});
    throw err;
  }
};

/** El archivo existe en el almacenamiento. */
export const fileExists = async (key) => {
  try {
    return (await fsp.stat(resolveKey(key))).isFile();
  } catch (err) {
    if (isMissing(err)) return false;
    throw err;
  }
};

/** Flujo de lectura del archivo (quien llama verificó antes con `fileExists`). */
export const readFileStream = (key) => fs.createReadStream(resolveKey(key));

/** El archivo completo en memoria, o null si no está (para incrustarlo en un PDF). */
export const readStoredFile = async (key) => {
  try {
    return await fsp.readFile(resolveKey(key));
  } catch (err) {
    if (isMissing(err)) return null;
    throw err;
  }
};

/** Borra el archivo; si ya no estaba, no hace nada. */
export const deleteFile = async (key) => {
  await fsp.rm(resolveKey(key), { force: true });
};

const walk = async (dir, relative = []) => {
  let entries;
  try {
    entries = await fsp.readdir(dir, { withFileTypes: true });
  } catch (err) {
    if (isMissing(err)) return [];
    throw err;
  }
  const nested = await Promise.all(
    entries.map(async (entry) => {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) return walk(full, [...relative, entry.name]);
      if (!entry.isFile()) return [];
      const { mtime } = await fsp.stat(full);
      return [{ full, key: [...relative, entry.name].join("/"), modifiedAt: mtime }];
    })
  );
  return nested.flat();
};

/**
 * Archivos guardados antes de `olderThan`, para la limpieza (`attachments-cleanup`). Devuelve las claves
 * válidas (`files`) y los temporales que quedaron de una escritura interrumpida (`temporaries`, solo cuántos:
 * se borran aquí mismo porque nunca tuvieron fila).
 */
export const listStoredFiles = async ({ olderThan }) => {
  const all = (await walk(path.resolve(ENV.filesDir))).filter((file) => file.modifiedAt < olderThan);
  const temporaries = all.filter((file) => file.key.includes(TEMP_MARK));
  await Promise.all(temporaries.map((file) => fsp.rm(file.full, { force: true })));
  const files = all
    .filter((file) => !file.key.includes(TEMP_MARK))
    .filter((file) => {
      try {
        resolveKey(file.key);
        return true;
      } catch {
        return false;
      }
    })
    .map(({ key, modifiedAt }) => ({ key, modifiedAt }));
  return { files, temporaries: temporaries.length };
};
