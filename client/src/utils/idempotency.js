// Idempotency-Key (DEC-016): clave nueva al ABRIR un formulario de creación, reutilizada en cada
// intento de guardar ese formulario. `null` al editar.
export const IDEMPOTENCY_HEADER = 'Idempotency-Key';

export const newIdempotencyKey = () => crypto.randomUUID();

export const idempotencyConfig = (key) => (key ? { headers: { [IDEMPOTENCY_HEADER]: key } } : {});
