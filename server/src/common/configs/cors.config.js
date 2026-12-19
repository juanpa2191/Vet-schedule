// CORS con allowlist (DEC-011). La misma lista sirve a Socket.IO cuando el proyecto lo agregue.
import { ENV } from "./env.config.js";

export const corsOptions = {
  origin(origin, callback) {
    // Sin Origin: misma máquina, curl o el propio servidor sirviendo la SPA.
    if (!origin || ENV.corsOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(null, false);
  },
  credentials: true,
  methods: ["GET", "HEAD", "POST", "PUT", "DELETE"],
  allowedHeaders: ["Content-Type", "Authorization", "Idempotency-Key"],
};
