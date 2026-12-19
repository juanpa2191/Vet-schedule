import { SIGNATURE_MAX_BYTES, detectImageMime, parseSignatureImage, toDataUrl } from "../../../../src/modules/security/users/usersTerms.js";

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2]);

describe("usersTerms: firma (ADR-0005, decisión 5)", () => {
  it("reconoce PNG y JPEG por su cabecera", () => {
    expect(detectImageMime(PNG)).toBe("image/png");
    expect(detectImageMime(JPEG)).toBe("image/jpeg");
    expect(detectImageMime(Buffer.from("GIF89a"))).toBeNull();
  });

  it("acepta data URL o base64 y devuelve tipo y tamaño reales", () => {
    expect(parseSignatureImage(toDataUrl("image/png", PNG))).toMatchObject({ mime: "image/png", size: PNG.length });
    expect(parseSignatureImage(JPEG.toString("base64"))).toMatchObject({ mime: "image/jpeg", size: JPEG.length });
  });

  it("el tipo sale del contenido, no de lo que dice el data URL", () => {
    expect(parseSignatureImage(`data:image/jpeg;base64,${PNG.toString("base64")}`).mime).toBe("image/png");
    expect(() => parseSignatureImage(`data:image/png;base64,${Buffer.from("<svg/>").toString("base64")}`)).toThrow("PNG o JPEG");
  });

  it("rechaza lo vacío, lo que no es base64 y lo que pasa de 200 KB", () => {
    expect(() => parseSignatureImage("")).toThrow();
    expect(() => parseSignatureImage("no es base64!")).toThrow();
    const big = Buffer.concat([PNG, Buffer.alloc(SIGNATURE_MAX_BYTES)]);
    expect(() => parseSignatureImage(big.toString("base64"))).toThrow("200 KB");
  });
});
