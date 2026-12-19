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
