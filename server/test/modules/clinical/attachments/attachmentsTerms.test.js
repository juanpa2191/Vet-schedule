import {
  ATTACHMENT_MAX_BYTES,
  attachmentHistoryRow,
  attachmentLabel,
  cleanOriginalName,
  contentDisposition,
  detectAttachmentMime,
  fileResponseHeaders,
  isImageMime,
  isValidVoidReason,
} from "../../../../src/modules/clinical/attachments/attachmentsTerms.js";

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
const WEBP = Buffer.concat([Buffer.from("RIFF"), Buffer.from([0x24, 0, 0, 0]), Buffer.from("WEBPVP8 ")]);
const PDF = Buffer.from("%PDF-1.7\n");

describe("reglas de los adjuntos (ADR-0020)", () => {
  it("reconoce el tipo por la cabecera: JPEG, PNG, WebP y PDF", () => {
    expect(detectAttachmentMime(JPEG)).toBe("image/jpeg");
    expect(detectAttachmentMime(PNG)).toBe("image/png");
    expect(detectAttachmentMime(WEBP)).toBe("image/webp");
    expect(detectAttachmentMime(PDF)).toBe("application/pdf");
  });

  it("rechaza lo demás aunque se llame .jpg: texto, HTML, GIF, RIFF que no es WebP, vacío", () => {
    expect(detectAttachmentMime(Buffer.from("hola, no soy una imagen"))).toBeNull();
    expect(detectAttachmentMime(Buffer.from("<html><script>alert(1)</script>"))).toBeNull();
    expect(detectAttachmentMime(Buffer.from("GIF89a....."))).toBeNull();
    expect(detectAttachmentMime(Buffer.concat([Buffer.from("RIFF"), Buffer.from([0, 0, 0, 0]), Buffer.from("WAVEfmt ")]))).toBeNull();
    expect(detectAttachmentMime(Buffer.alloc(0))).toBeNull();
    expect(detectAttachmentMime(null)).toBeNull();
  });

  it("límite de 10 MB; solo las imágenes sirven de foto", () => {
    expect(ATTACHMENT_MAX_BYTES).toBe(10_485_760);
    expect(isImageMime("image/webp")).toBe(true);
    expect(isImageMime("application/pdf")).toBe(false);
  });

  it("el motivo de anulación va de 3 a 300 caracteres sin contar los espacios", () => {
    expect(isValidVoidReason("  ab  ")).toBe(false);
    expect(isValidVoidReason("abc")).toBe(true);
    expect(isValidVoidReason("x".repeat(300))).toBe(true);
    expect(isValidVoidReason("x".repeat(301))).toBe(false);
    expect(isValidVoidReason(undefined)).toBe(false);
  });

  it("limpia el nombre original: sin carpetas, controles ni caracteres de ruta", () => {
    expect(cleanOriginalName("C:\\fotos\\herida.jpg")).toBe("herida.jpg");
    expect(cleanOriginalName("../../etc/passwd")).toBe("passwd");
    expect(cleanOriginalName('a"b<c>\u0000d\u202e.pdf')).toBe("abcd.pdf");
    expect(cleanOriginalName("   ")).toBe("archivo");
    expect(cleanOriginalName("x".repeat(400))).toHaveLength(255);
  });

  it("Content-Disposition con la extensión del tipo guardado, nombre ASCII y UTF-8", () => {
    expect(contentDisposition({ originalName: "Resultado ñandú.png", mime: "application/pdf", download: true })).toBe(
      "attachment; filename=\"Resultado _and_.pdf\"; filename*=UTF-8''Resultado%20%C3%B1and%C3%BA.pdf"
    );
    expect(contentDisposition({ originalName: 'mal";nombre', mime: "image/jpeg", download: false })).toBe("inline; filename=\"mal_nombre.jpg\"; filename*=UTF-8''mal%3Bnombre.jpg");
  });

  it("encabezados de la descarga: nosniff, sin caché y sandbox", () => {
    expect(fileResponseHeaders({ mime: "image/png", size: 10, originalName: "a.png", download: false })).toEqual({
      "Content-Type": "image/png",
      "Content-Length": "10",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
      "Content-Disposition": "inline; filename=\"a.png\"; filename*=UTF-8''a.png",
      "Content-Security-Policy": "sandbox; default-src 'none'; img-src 'self'; style-src 'unsafe-inline'",
      "Cross-Origin-Resource-Policy": "same-origin",
    });
  });

  it("la línea del historial no cambia el estado; DETACH lleva el motivo", () => {
    const ctx = { useId: "u", operationId: "op" };
    expect(attachmentHistoryRow("ATTACH", { clr_state: "CLOSED" }, ctx)).toEqual({
      crh_action: "ATTACH",
      crh_state_from: "CLOSED",
      crh_state_to: "CLOSED",
      crh_reason: null,
      crh_operation_id: "op",
      crh_create_by: "u",
    });
    expect(attachmentHistoryRow("DETACH", { clr_state: "OPEN" }, ctx, "  error  ").crh_reason).toBe("error");
    expect(attachmentLabel({ att_title: null, att_original_name: "a.pdf" })).toBe("a.pdf");
  });
});
