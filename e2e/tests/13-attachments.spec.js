// Adjuntos y foto de la mascota en la clínica A (ADR-0020): la veterinaria abre la desparasitación ya
// cerrada (archivo 11), le sube una foto PNG (el navegador la reduce a JPEG) y un PDF, los ve en la
// galería, abre la foto en el visor y el PDF en una pestaña nueva, anula el PDF con motivo y ve las dos
// líneas en el historial del registro; en la ficha ve la sección "Archivos" (con los anulados) y sube
// la foto de la mascota, que sale en la ficha y en el listado. La clínica B no puede leer ni listar los
// adjuntos ni la foto de A (por la API, con la sesión de B: 404).
import { expect, test } from "@playwright/test";
import {
  dialog,
  expectToast,
  field,
  login,
  logout,
  openPage,
  readState,
  row,
  rowAction,
  shot,
  signaturePng,
  writeState,
} from "../support/helpers.js";

test.describe.configure({ mode: "serial" });

let page;
let state;
let names;
let petTitle;
const ids = {};

// Un PDF mínimo: el servidor reconoce el tipo por la cabecera "%PDF-".
const PDF = Buffer.from(
  "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n",
);

test.beforeAll(async ({ browser }) => {
  state = readState();
  names = { photo: `Herida pata ${state.run}`, pdf: `Hemograma ${state.run}` };
  petTitle = new RegExp(`^${state.petA.name} · historia \\d+$`);
  page = await browser.newPage();
  await login(page, { email: state.vetA.email, password: state.vetA.password });
});

test.afterAll(async () => {
  await page?.close();
});

const openPetDetail = async () => {
  await openPage(page, "/clinical/pets", "Mascotas");
  await rowAction(page, row(page, state.petA.name), "Ver ficha");
  const pet = dialog(page, petTitle);
  await expect(pet).toBeVisible();
  await expect(pet.getByText("Historia clínica")).toBeVisible();
  return pet;
};

/** Elige el archivo en la zona de subida, la categoría y el título, y lo sube. */
const uploadFile = async (scope, { file, category, title, expectedName }) => {
  await scope
    .locator('input[type="file"][aria-label="Archivo"]')
    .setInputFiles(file);
  await expect(
    scope.getByText(new RegExp(`^${expectedName.replace(".", "\\.")} · `)),
  ).toBeVisible();
  await scope.getByRole("radio", { name: category, exact: true }).check();
  await field(scope, "Título (opcional)").fill(title);
  const response = page.waitForResponse(
    (r) =>
      r.url().includes("/upload_attachment") && r.request().method() === "POST",
  );
  await scope.getByRole("button", { name: "Subir archivo" }).click();
  const uploaded = await response;
  expect(uploaded.status()).toBe(201);
  await expectToast(page, "Adjunto guardado.");
  return (await uploaded.json()).attId;
};

test("la veterinaria adjunta una foto y un PDF a la desparasitación cerrada, los ve y anula el PDF", async () => {
  const pet = await openPetDetail();
  const listed = page.waitForResponse((r) =>
    r.url().includes("/list_attachments"),
  );
  await pet
    .getByRole("button")
    .filter({ hasText: "Desparasitación" })
    .filter({ hasText: "Cerrado" })
    .first()
    .click();
  const record = dialog(page, /^Desparasitación · /);
  await expect(record).toBeVisible();
  ids.petId = new URL((await listed).url()).searchParams.get("petId");
  await expect(record.getByText("Subir un archivo")).toBeVisible();
  await expect(
    record.getByText(
      "No subas documentos de identidad ni datos bancarios del propietario.",
    ),
  ).toBeVisible();
  await shot(page, "130-a-vet-registro-sin-adjuntos");

  // La foto PNG se reduce en el navegador y sube como JPEG (ADR-0020, decisión 5).
  ids.photo = await uploadFile(record, {
    file: { name: "herida.png", mimeType: "image/png", buffer: signaturePng() },
    category: "Foto clínica",
    title: names.photo,
    expectedName: "herida.jpg",
  });
  // La miniatura se pide cuando se ve en pantalla.
  await record.getByText(names.photo, { exact: true }).scrollIntoViewIfNeeded();
  await expect(record.getByRole("img", { name: names.photo })).toBeVisible();

  ids.pdf = await uploadFile(record, {
    file: { name: "hemograma.pdf", mimeType: "application/pdf", buffer: PDF },
    category: "Laboratorio",
    title: names.pdf,
    expectedName: "hemograma.pdf",
  });
  await expect(record.getByText(names.pdf, { exact: true })).toBeVisible();
  await expect(record.getByText(/^Adjunto agregado · /)).toHaveCount(2);
  await shot(page, "131-a-vet-registro-con-adjuntos");

  // La foto en el visor.
  await record.getByRole("button", { name: `Ver ${names.photo}` }).click();
  const viewer = dialog(page, names.photo);
  await expect(viewer.getByRole("img", { name: names.photo })).toBeVisible();
  await shot(page, "132-a-vet-visor-de-la-foto");
  await viewer.getByRole("button", { name: "Cancelar" }).click();
  await expect(viewer).toBeHidden();

  // El PDF en una pestaña nueva, pedido con la sesión.
  const pdfResponse = page.waitForResponse(
    (r) =>
      r.url().includes("/get_attachment_file") && r.url().includes(ids.pdf),
  );
  const popup = page.waitForEvent("popup");
  await record.getByRole("button", { name: `Abrir ${names.pdf}` }).click();
  const response = await pdfResponse;
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("application/pdf");
  expect(response.headers()["x-content-type-options"]).toBe("nosniff");
  await (await popup).close();

  // Anular el PDF con motivo: sale de la galería y deja su línea en el historial.
  await record.getByRole("button", { name: `Anular ${names.pdf}` }).click();
  const voiding = dialog(page, `¿Anular "${names.pdf}"?`);
  await field(voiding, "Motivo de la anulación").fill("Era de otra mascota");
  await voiding.getByRole("button", { name: "Anular", exact: true }).click();
  await expect(voiding).toBeHidden();
  await expectToast(page, "Adjunto anulado.");
  await expect(record.getByText(names.pdf, { exact: true })).toHaveCount(0);
  await expect(record.getByText(/^Adjunto anulado · /)).toBeVisible();
  await expect(record.getByText("Motivo: Era de otra mascota")).toBeVisible();
  await shot(page, "133-a-vet-adjunto-anulado");
  await page.keyboard.press("Escape");
  await expect(record).toBeHidden();
  await page.keyboard.press("Escape");
  writeState({ attachmentsA: { ...ids } });
});

test("la ficha muestra los archivos de la mascota (con los anulados) y la foto de perfil", async () => {
  const pet = await openPetDetail();
  await expect(pet.getByText("Archivos", { exact: true })).toBeVisible();
  const gallery = pet.getByRole("list", { name: "Adjuntos" });
  await gallery
    .getByText(names.photo, { exact: true })
    .scrollIntoViewIfNeeded();
  await expect(gallery.getByRole("img", { name: names.photo })).toBeVisible();
  await expect(
    gallery.getByText(/^Desparasitación del /).first(),
  ).toBeVisible();
  await expect(gallery.getByText(names.pdf, { exact: true })).toHaveCount(0);
  await pet.getByRole("switch", { name: "Ver anulados" }).check();
  await expect(gallery.getByText(names.pdf, { exact: true })).toBeVisible();
  await expect(gallery.getByText("Anulado", { exact: true })).toBeVisible();
  await expect(gallery.getByText("Motivo: Era de otra mascota")).toBeVisible();
  await shot(page, "134-a-vet-ficha-archivos");

  const saved = page.waitForResponse((r) =>
    r.url().includes("/save_pet_photo"),
  );
  await pet
    .locator('input[type="file"][aria-label="Foto de la mascota"]')
    .setInputFiles({
      name: "perfil.png",
      mimeType: "image/png",
      buffer: signaturePng(),
    });
  const response = await saved;
  expect(response.status()).toBe(200);
  ids.petPhoto = (await response.json()).attId;
  await expectToast(page, "Foto guardada.");
  await pet
    .getByRole("button", { name: "Cambiar foto" })
    .scrollIntoViewIfNeeded();
  await expect(pet.getByRole("img", { name: state.petA.name })).toBeVisible();
  await expect(pet.getByRole("button", { name: "Cambiar foto" })).toBeVisible();
  await shot(page, "135-a-vet-ficha-con-foto");
  await page.keyboard.press("Escape");

  await openPage(page, "/clinical/pets", "Mascotas");
  await expect(
    row(page, state.petA.name).getByRole("img", { name: state.petA.name }),
  ).toBeVisible();
  await shot(page, "136-a-vet-listado-con-foto");
  writeState({ attachmentsA: { ...ids } });
});

test("la clínica B no lista ni descarga los adjuntos ni la foto de la clínica A", async () => {
  await logout(page);
  await login(page, {
    email: state.clinics.b.admin.email,
    password: state.passwordB,
  });
  const api = page.request;
  const list = await api.get("/api/clinical/attachments/list_attachments", {
    params: { petId: ids.petId },
  });
  expect(list.status()).toBe(404);
  for (const attId of [ids.photo, ids.pdf, ids.petPhoto]) {
    const file = await api.get(
      "/api/clinical/attachments/get_attachment_file",
      { params: { attId } },
    );
    expect(file.status()).toBe(404);
  }
  const photo = await api.get("/api/clinical/pets/get_pet_photo", {
    params: { petId: ids.petId },
  });
  expect(photo.status()).toBe(404);
  const voided = await api.put("/api/clinical/attachments/void_attachment", {
    data: { attId: ids.photo, reason: "Intento de otra clínica" },
  });
  expect(voided.status()).toBe(404);
});
