// Error con estado HTTP y mensaje curado para el usuario final (ERROR_HANDLING_STANDARD, regla 2).
// `data` solo cuando el cliente necesita actuar (por ejemplo, el registro existente en un duplicado).

export const httpError = (statusCode, message, data) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  if (data !== undefined) error.data = data;
  return error;
};

export const notFound = (message = "No se encontró el registro.") => httpError(404, message);
