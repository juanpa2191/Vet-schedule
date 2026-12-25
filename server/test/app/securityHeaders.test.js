// Encabezados de seguridad de la app (helmet): la CSP deja mostrar imágenes `blob:`, que es como el
// cliente muestra las fotos y adjuntos pedidos con la sesión (ADR-0020, decisión 10; DEC-049), y no
// abre nada más.
import { createApp } from "../../app.js";

describe("Encabezados de seguridad", () => {
  let server;
  let baseUrl;

  beforeAll(async () => {
    server = createApp().listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  afterAll(() => new Promise((resolve) => server.close(resolve)));

  test("la CSP permite imágenes blob: y mantiene el resto de los valores de helmet", async () => {
    const response = await fetch(`${baseUrl}/api/ruta-que-no-existe`);
    const csp = response.headers.get("content-security-policy");
    expect(response.status).toBe(404);
    expect(csp).toContain("img-src 'self' data: blob:");
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("object-src 'none'");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
  });
});
