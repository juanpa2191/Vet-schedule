// Documentos PDF con pdfkit (ADR-0012, DEC-027): solo presenta. No lee la BD ni calcula: el módulo
// arma los datos con sus reglas y aquí se dibujan. Devuelve el archivo completo en memoria.
import PDFDocument from "pdfkit";

const MARGIN = 50;
const MUTED = "#555555";
const SEX_NAMES = Object.freeze({ M: "Macho", F: "Hembra", UNKNOWN: "Sin definir" });

/** Fecha corta en la zona de la clínica: "19/12/2026". */
const formatDay = (date, timezone) =>
  new Intl.DateTimeFormat("es-CO", { timeZone: timezone || "UTC", day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(date));

/** Junta las partes que existen con " · ". */
const joined = (...parts) => parts.filter((part) => part !== null && part !== undefined && part !== "").join(" · ");

/** Termina el documento y entrega sus bytes. */
const toBuffer = (doc) =>
  new Promise((resolve, reject) => {
    const chunks = [];
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    doc.end();
  });

const label = (doc, text) => doc.font("Helvetica-Bold").fontSize(9).fillColor(MUTED).text(text.toUpperCase()).fillColor("black").font("Helvetica").fontSize(10);

/**
 * Fórmula médica (ADR-0012, decisión 4): encabezado de la clínica, número y fecha, propietario y
 * mascota, diagnóstico, medicamentos, observaciones y la firma del veterinario con su tarjeta. Si se
 * corrigió después de cerrada, lo dice. `signature` es { image: Buffer PNG o JPEG, mime } o null.
 */
export const renderPrescriptionPdf = (data) => {
  const doc = new PDFDocument({ size: "LETTER", margin: MARGIN, info: { Title: `Fórmula médica ${data.number}`, Author: data.clinic.name } });
  const width = doc.page.width - MARGIN * 2;

  doc.font("Helvetica-Bold").fontSize(16).text(data.clinic.name);
  doc.font("Helvetica").fontSize(9).fillColor(MUTED);
  doc.text(joined(`NIT ${data.clinic.taxId}`, data.clinic.address, data.clinic.city));
  doc.text(joined(data.clinic.phone, data.clinic.email));
  doc.fillColor("black").moveDown(1);

  doc.font("Helvetica-Bold").fontSize(13).text(`Fórmula médica N.º ${data.number}`, { continued: true });
  doc.font("Helvetica").fontSize(10).text(`   ${formatDay(data.attendedAt, data.timezone)}`);
  if (data.correctedAt) doc.fontSize(9).fillColor(MUTED).text(`Corregida el ${formatDay(data.correctedAt, data.timezone)}`).fillColor("black").fontSize(10);
  doc.moveDown(0.8);

  label(doc, "Propietario");
  doc.text(joined(data.owner.name, data.owner.document, data.owner.mobile));
  doc.moveDown(0.5);
  label(doc, "Paciente");
  doc.text(joined(data.pet.name, `Historia ${data.pet.recordNumber}`, data.pet.species, data.pet.breed, SEX_NAMES[data.pet.sex] ?? null));
  doc.moveDown(0.5);

  if (data.diagnosis) {
    label(doc, "Diagnóstico");
    doc.text(data.diagnosis, { width });
    doc.moveDown(0.5);
  }

  label(doc, "Medicamentos");
  doc.moveDown(0.2);
  data.items.forEach((item, index) => {
    doc.font("Helvetica-Bold").text(`${index + 1}. ${joined(item.drug, item.presentation)}`, { width });
    doc.font("Helvetica").text(joined(`Dosis: ${item.dose}`, item.route ? `Vía: ${item.route}` : null, `Frecuencia: ${item.frequency}`, `Duración: ${item.duration}`, item.quantity ? `Cantidad: ${item.quantity}` : null), {
      width,
      indent: 14,
    });
    if (item.instructions) doc.fillColor(MUTED).text(item.instructions, { width, indent: 14 }).fillColor("black");
    doc.moveDown(0.4);
  });

  if (data.notes) {
    doc.moveDown(0.3);
    label(doc, "Observaciones");
    doc.text(data.notes, { width });
  }

  // Firma al final: si no cabe en la página, pasa a la siguiente.
  if (doc.y > doc.page.height - MARGIN - 130) doc.addPage();
  doc.moveDown(2);
  if (data.signature) {
    doc.image(data.signature.image, MARGIN, doc.y, { fit: [180, 70] });
    doc.y += 74;
  } else {
    doc.moveDown(3);
  }
  doc.moveTo(MARGIN, doc.y).lineTo(MARGIN + 220, doc.y).strokeColor(MUTED).stroke();
  doc.moveDown(0.3);
  doc.font("Helvetica-Bold").text(data.vet.name ?? "");
  doc.font("Helvetica").fontSize(9).text(data.vet.professionalCard ? `Tarjeta profesional ${data.vet.professionalCard}` : "");

  return toBuffer(doc);
};

/** Importe en pesos para el PDF: "$ 12.345,50". Recibe el texto canónico ("12345.50"); no calcula. */
const pesos = (text) => {
  if (text === null || text === undefined) return "";
  const negative = String(text).startsWith("-");
  const [integer, decimals = "00"] = String(text).replace("-", "").split(".");
  const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${negative ? "-" : ""}$ ${grouped},${decimals.padEnd(2, "0")}`;
};

/** Fecha y hora en la zona de la clínica: "23/12/2026 10:15". */
const formatDateTime = (date, timezone) =>
  new Intl.DateTimeFormat("es-CO", { timeZone: timezone || "UTC", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).format(
    new Date(date)
  );

/** Fila de dos columnas: etiqueta a la izquierda, valor a la derecha. */
const amountRow = (doc, text, value, width, bold = false) => {
  const y = doc.y;
  doc.font(bold ? "Helvetica-Bold" : "Helvetica").text(text, MARGIN, y, { width: width - 140 });
  doc.text(value, MARGIN + width - 140, y, { width: 140, align: "right" });
  doc.font("Helvetica");
};

/**
 * Recibo de caja de una venta pagada sin factura electrónica (ADR-0017, decisión 9): datos de la
 * clínica, número, comprador, líneas con su IVA, totales, pagos y la leyenda "no es una factura".
 * Los importes llegan como texto canónico; aquí solo se dibujan.
 */
export const renderReceiptPdf = (data) => {
  const doc = new PDFDocument({ size: "LETTER", margin: MARGIN, info: { Title: `${data.title ?? "Recibo de caja"} ${data.number}`, Author: data.clinic.name } });
  const width = doc.page.width - MARGIN * 2;
  doc.font("Helvetica-Bold").fontSize(16).text(data.clinic.name);
  doc.font("Helvetica").fontSize(9).fillColor(MUTED).text(joined(`NIT ${data.clinic.taxId}`, data.clinic.address, data.clinic.city));
  doc.text(joined(data.clinic.phone, data.clinic.email)).fillColor("black").moveDown(1);
  doc.font("Helvetica-Bold").fontSize(13).text(`${data.title ?? "Recibo de caja"} ${data.number}`, { continued: true });
  doc.font("Helvetica").fontSize(10).text(`   ${formatDateTime(data.paidAt, data.timezone)}`);
  doc.fontSize(9).fillColor(MUTED).text("Este documento no es una factura.").fillColor("black").fontSize(10).moveDown(0.8);
  label(doc, "Comprador");
  doc.text(data.buyer);
  if (data.pet) doc.text(`Paciente: ${data.pet}`);
  doc.moveDown(0.6);
  label(doc, "Detalle");
  doc.moveDown(0.2);
  for (const line of data.lines) {
    amountRow(doc, `${line.quantity} × ${line.description}${line.discount !== "0.00" ? ` (descuento ${pesos(line.discount)})` : ""}`, pesos(line.total), width);
  }
  doc.moveDown(0.6);
  amountRow(doc, "Base", pesos(data.subtotal), width);
  amountRow(doc, "IVA", pesos(data.vatTotal), width);
  amountRow(doc, "Total", pesos(data.total), width, true);
  doc.moveDown(0.6);
  label(doc, "Pagos");
  for (const payment of data.payments) amountRow(doc, joined(payment.label, payment.reference), pesos(payment.amount), width);
  if (data.change !== "0.00") amountRow(doc, "Cambio", pesos(data.change), width);
  if (data.notes) {
    doc.moveDown(0.6);
    label(doc, "Observaciones");
    doc.text(data.notes, MARGIN, doc.y, { width });
  }
  if (data.cufe) doc.moveDown(0.5).fontSize(8).fillColor(MUTED).text(`CUFE: ${data.cufe}`, MARGIN, doc.y, { width });
  doc.moveDown(1).fontSize(8).fillColor(MUTED).text(`Atendió: ${data.cashierName ?? ""}`, MARGIN, doc.y, { width });
  return toBuffer(doc);
};

/** Cierre (o corte) de un turno de caja (ADR-0017, decisión 7): totales por medio, movimientos y arqueo. */
export const renderCashClosePdf = ({ clinic, timezone, session }) => {
  const doc = new PDFDocument({ size: "LETTER", margin: MARGIN, info: { Title: "Turno de caja", Author: clinic.name } });
  const width = doc.page.width - MARGIN * 2;
  doc.font("Helvetica-Bold").fontSize(16).text(clinic.name);
  doc.font("Helvetica").fontSize(9).fillColor(MUTED).text(`NIT ${clinic.taxId}`).fillColor("black").moveDown(1);
  doc.font("Helvetica-Bold").fontSize(13).text(session.state === "CLOSED" ? "Cierre de turno de caja" : "Corte parcial de turno de caja");
  doc.font("Helvetica").fontSize(10).text(`Cajero: ${session.cashierName ?? ""}`);
  doc.text(`Abierto: ${formatDateTime(session.openedAt, timezone)}`);
  if (session.closedAt) doc.text(`Cerrado: ${formatDateTime(session.closedAt, timezone)} por ${session.closedByName ?? ""}`);
  doc.moveDown(0.8);
  label(doc, "Cobros por medio de pago");
  for (const row of session.byMethod) amountRow(doc, row.label, pesos(row.amount), width);
  amountRow(doc, `Ventas (${session.salesCount})`, pesos(session.salesTotal), width, true);
  doc.moveDown(0.6);
  label(doc, "Efectivo");
  amountRow(doc, "Base", pesos(session.openingAmount), width);
  amountRow(doc, "Cambio entregado", pesos(session.changeTotal), width);
  amountRow(doc, "Ingresos", pesos(session.insTotal), width);
  amountRow(doc, "Egresos", pesos(session.outsTotal), width);
  amountRow(doc, "Reembolsos en efectivo", pesos(session.refundsTotal), width);
  amountRow(doc, "Efectivo esperado", pesos(session.expectedAmount ?? session.expectedCash), width, true);
  if (session.countedAmount) {
    amountRow(doc, "Efectivo contado", pesos(session.countedAmount), width, true);
    amountRow(doc, "Diferencia", pesos(session.difference), width, true);
  }
  if (session.closeReason) doc.moveDown(0.4).text(`Motivo: ${session.closeReason}`, MARGIN, doc.y, { width });
  if (session.movements.length) {
    doc.moveDown(0.8);
    label(doc, "Ingresos y egresos");
    for (const m of session.movements) {
      amountRow(doc, `${formatDateTime(m.createdAt, timezone)} · ${m.type === "IN" ? "Ingreso" : "Egreso"} · ${m.reason}`, pesos(m.type === "IN" ? m.amount : `-${m.amount}`), width);
    }
  }
  return toBuffer(doc);
};

const DEWORMING_TYPE_NAMES = Object.freeze({ INTERNAL: "Interna", EXTERNAL: "Externa", BOTH: "Interna y externa" });
const TABLE_FONT_SIZE = 8;
const CELL_PADDING = 3;
/** Espacio reservado al pie de cada página ("Generado el … por …" y el número de página). */
const FOOTER_SPACE = 30;

/** Fecha sin hora ("AAAA-MM-DD", como la entrega el módulo) en "19/12/2026": sin zona, no se corre de día. */
const formatDateOnly = (value) => {
  if (!value) return "";
  const [year, month, day] = String(value).slice(0, 10).split("-");
  return `${day}/${month}/${year}`;
};

const bottomLimit = (doc) => doc.page.height - MARGIN - FOOTER_SPACE;

/** Alto de una fila: la celda más alta con su ancho. */
const rowHeight = (doc, columns, cells) =>
  Math.max(...columns.map((column, index) => doc.heightOfString(cells[index] || " ", { width: column.width - CELL_PADDING * 2 }))) + CELL_PADDING * 2;

const drawRow = (doc, columns, cells, { bold = false, shaded = false } = {}) => {
  doc.font(bold ? "Helvetica-Bold" : "Helvetica").fontSize(TABLE_FONT_SIZE);
  const height = rowHeight(doc, columns, cells);
  const top = doc.y;
  const totalWidth = columns.reduce((sum, column) => sum + column.width, 0);
  if (shaded) doc.rect(MARGIN, top, totalWidth, height).fillColor("#EEEEEE").fill().fillColor("black");
  let x = MARGIN;
  columns.forEach((column, index) => {
    doc.text(cells[index] || "", x + CELL_PADDING, top + CELL_PADDING, { width: column.width - CELL_PADDING * 2 });
    x += column.width;
  });
  doc.moveTo(MARGIN, top + height).lineTo(MARGIN + totalWidth, top + height).lineWidth(0.5).strokeColor("#BBBBBB").stroke();
  doc.x = MARGIN;
  doc.y = top + height;
};

/**
 * Tabla con encabezado que se repite en cada página: antes de cada fila se mide su alto y, si no cabe
 * sobre el pie, pasa a una página nueva con el título y el encabezado otra vez. Sin filas, "Sin registros".
 * `columns`: [{ header, width }]; `rows`: listas de textos en el orden de las columnas.
 */
const drawTable = (doc, { title, columns, rows }) => {
  const headers = columns.map((column) => column.header);
  const heading = (continued) => {
    label(doc, continued ? `${title} (continuación)` : title);
    doc.moveDown(0.2);
    drawRow(doc, columns, headers, { bold: true, shaded: true });
  };
  doc.font("Helvetica-Bold").fontSize(TABLE_FONT_SIZE);
  // El título, el encabezado y la primera fila van juntos: si no caben, empiezan en la página siguiente.
  const firstHeight = rowHeight(doc, columns, headers) + (rows[0] ? rowHeight(doc, columns, rows[0]) : 20) + 20;
  if (doc.y + firstHeight > bottomLimit(doc)) doc.addPage();
  heading(false);
  if (rows.length === 0) {
    doc.font("Helvetica").fontSize(9).fillColor(MUTED).text("Sin registros", MARGIN + CELL_PADDING, doc.y + CELL_PADDING).fillColor("black");
    doc.x = MARGIN;
    return;
  }
  for (const cells of rows) {
    doc.font("Helvetica").fontSize(TABLE_FONT_SIZE);
    if (doc.y + rowHeight(doc, columns, cells) > bottomLimit(doc)) {
      doc.addPage();
      heading(true);
    }
    drawRow(doc, columns, cells);
  }
};

/** Junta en líneas las partes que existen. */
const joinedLines = (...parts) => parts.filter(Boolean).join("\n");

/** Fecha de la atención en la zona de la clínica y, si se corrigió después de cerrada, cuándo. */
const attendedCell = (row, timezone) => joinedLines(formatDay(row.attendedAt, timezone), row.correctedAt ? `Corregida el ${formatDay(row.correctedAt, timezone)}` : null);

/**
 * Carnet de vacunas y desparasitación (ADR-0011, decisión 6; propuesta del carnet en PDF): encabezado de
 * la clínica, datos de la mascota (con su foto si llega `photo`, un Buffer PNG o JPEG), propietario solo
 * con nombre y teléfono, y las tablas de vacunas y de desparasitaciones cerradas en el orden en que
 * llegan (el módulo las ordena). Sin firma escaneada: cada fila nombra a su veterinario. Pie con
 * "Generado el … por …" en la zona de la clínica y el número de página.
 */
export const renderVaccinationCardPdf = (data) => {
  const doc = new PDFDocument({ size: "LETTER", margin: MARGIN, bufferPages: true, info: { Title: `Carnet de vacunas ${data.pet.name}`, Author: data.clinic.name } });
  const width = doc.page.width - MARGIN * 2;
  const { pet, timezone } = data;

  doc.font("Helvetica-Bold").fontSize(16).text(data.clinic.name);
  doc.font("Helvetica").fontSize(9).fillColor(MUTED);
  doc.text(joined(data.clinic.taxId ? `NIT ${data.clinic.taxId}` : null, data.clinic.address, data.clinic.city));
  doc.text(joined(data.clinic.phone, data.clinic.email));
  doc.fillColor("black").moveDown(1);
  doc.font("Helvetica-Bold").fontSize(13).text("Carnet de vacunas y desparasitación");
  doc.moveDown(0.8);

  // Datos de la mascota; la foto, si llega, a la derecha del bloque.
  const photoSize = 90;
  const blockTop = doc.y;
  const textWidth = data.photo ? width - photoSize - 12 : width;
  label(doc, "Mascota");
  doc.font("Helvetica-Bold").fontSize(12).text(pet.name, { width: textWidth });
  if (pet.deceasedAt) doc.font("Helvetica").fontSize(9).fillColor(MUTED).text(`Fallecida el ${formatDateOnly(pet.deceasedAt)}`, { width: textWidth }).fillColor("black");
  doc.font("Helvetica").fontSize(10);
  let birth = null;
  if (pet.birthDate) birth = `Nacimiento: ${formatDateOnly(pet.birthDate)}${pet.birthDateEstimated ? " (aprox.)" : ""}`;
  doc.text(joined(`Historia ${pet.recordNumber}`, pet.species, pet.breed, SEX_NAMES[pet.sex] ?? null), { width: textWidth });
  doc.text(joined(pet.color ? `Color: ${pet.color}` : null, birth, pet.microchip ? `Microchip: ${pet.microchip}` : null) || " ", { width: textWidth });
  doc.moveDown(0.5);
  label(doc, "Propietario");
  doc.text(joined(data.owner.name, data.owner.phone), { width: textWidth });
  if (data.photo) {
    doc.image(data.photo, MARGIN + width - photoSize, blockTop, { fit: [photoSize, photoSize], align: "center", valign: "center" });
    doc.y = Math.max(doc.y, blockTop + photoSize);
  }
  doc.x = MARGIN;
  doc.moveDown(1);

  drawTable(doc, {
    title: "Vacunas",
    columns: [
      { header: "Fecha", width: 70 },
      { header: "Vacuna", width: 112 },
      { header: "Laboratorio", width: 72 },
      { header: "Lote", width: 60 },
      { header: "Próxima dosis", width: 62 },
      { header: "Veterinario", width: width - 376 },
    ],
    rows: data.vaccinations.map((row) => [
      attendedCell(row, timezone),
      row.vaccine,
      row.laboratory,
      row.lot,
      formatDateOnly(row.nextDoseDate),
      joinedLines(row.vetName, row.professionalCard ? `T.P. ${row.professionalCard}` : null),
    ]),
  });
  doc.moveDown(1.2);

  drawTable(doc, {
    title: "Desparasitaciones",
    columns: [
      { header: "Fecha", width: 70 },
      { header: "Tipo", width: 70 },
      { header: "Producto", width: 120 },
      { header: "Dosis", width: 92 },
      { header: "Próxima fecha", width: 62 },
      { header: "Veterinario", width: width - 414 },
    ],
    rows: data.dewormings.map((row) => [
      attendedCell(row, timezone),
      DEWORMING_TYPE_NAMES[row.type] ?? row.type,
      row.product,
      row.dose,
      formatDateOnly(row.nextDate),
      joinedLines(row.vetName, row.professionalCard ? `T.P. ${row.professionalCard}` : null),
    ]),
  });

  // Pie en cada página: se escribe al final, cuando ya se sabe cuántas páginas hay.
  const generated = `Generado el ${formatDateTime(data.generatedAt, timezone)} por ${data.generatedBy ?? ""}`;
  const range = doc.bufferedPageRange();
  for (let index = range.start; index < range.start + range.count; index += 1) {
    doc.switchToPage(index);
    const bottom = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    const y = doc.page.height - MARGIN - 12;
    doc.font("Helvetica").fontSize(8).fillColor(MUTED);
    doc.text(generated, MARGIN, y, { width: width - 90, lineBreak: false });
    doc.text(`Página ${index - range.start + 1} de ${range.count}`, MARGIN + width - 90, y, { width: 90, align: "right", lineBreak: false });
    doc.fillColor("black");
    doc.page.margins.bottom = bottom;
  }
  return toBuffer(doc);
};
