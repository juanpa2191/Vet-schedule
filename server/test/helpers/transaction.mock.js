// Simula lo que transaction.service.js ejecuta en crudo: el SET de la espera de bloqueo y el
// SELECT … FOR UPDATE, que devuelve los ids pedidos como si existieran (DEC-012).
import { jest } from "@jest/globals";

export const transactionRawMocks = () => ({
  $executeRawUnsafe: jest.fn().mockResolvedValue(0),
  $queryRawUnsafe: jest.fn().mockImplementation((_sql, ...ids) => Promise.resolve(ids.map((id) => ({ id })))),
});
