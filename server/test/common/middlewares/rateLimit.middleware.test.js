// Límite de autenticación (DEC-003): abrir la app sin sesión no gasta intentos; un login fallido y una
// renovación con cookie que falla sí (deuda corregida el 2026-12-22, aprobada por Juan).
import express from "express";
import cookieParser from "cookie-parser";
import { authRateLimit, isAnonymousRefresh } from "../../../src/common/middlewares/rateLimit.middleware.js";
import { REFRESH_COOKIE } from "../../../src/common/services/session.service.js";

const startApp = () => {
  const app = express();
  app.disable("x-powered-by");
  app.use(cookieParser());
  const auth = express.Router();
  const unauthorized = (_req, res) => res.status(401).json({ success: false });
  auth.post("/login", authRateLimit, unauthorized);
  auth.post("/refresh", authRateLimit, unauthorized);
  app.use("/api/auth", auth);
  return new Promise((resolve) => {
    const server = app.listen(0, () => resolve(server));
  });
};

describe("authRateLimit", () => {
  let server;
  let base;

  beforeAll(async () => {
    server = await startApp();
    base = `http://127.0.0.1:${server.address().port}/api/auth`;
  });

  afterAll(() => new Promise((resolve) => server.close(resolve)));

  const post = (path, headers = {}) => fetch(`${base}${path}`, { method: "POST", headers }).then((res) => res.status);

  it("abrir la app sin sesión muchas veces no gasta intentos", async () => {
    for (let i = 0; i < 15; i += 1) expect(await post("/refresh")).toBe(401);
    expect(await post("/login")).toBe(401);
  });

  it("los logins fallidos siguen limitados a 10 cada 15 minutos", async () => {
    // Ya hubo 1 en la prueba anterior: 9 más llegan a 10; el siguiente se rechaza.
    for (let i = 0; i < 9; i += 1) expect(await post("/login")).toBe(401);
    expect(await post("/login")).toBe(429);
    // Agotado el límite, una renovación con cookie también se rechaza.
    expect(await post("/refresh", { Cookie: `${REFRESH_COOKIE}=robado` })).toBe(429);
  });
});

describe("isAnonymousRefresh", () => {
  const req = (extra) => ({ method: "POST", baseUrl: "/api/auth", path: "/refresh", cookies: {}, ...extra });

  it("solo la renovación sin cookie", () => {
    expect(isAnonymousRefresh(req())).toBe(true);
    expect(isAnonymousRefresh(req({ cookies: { [REFRESH_COOKIE]: "x" } }))).toBe(false);
    expect(isAnonymousRefresh(req({ path: "/login" }))).toBe(false);
    expect(isAnonymousRefresh(req({ method: "GET" }))).toBe(false);
  });
});
