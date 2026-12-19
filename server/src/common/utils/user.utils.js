// Autor por nombre en los listados (DEC-014): el cliente nunca muestra un id de usuario crudo.

export const USER_NAME_SELECT = Object.freeze({ select: { use_name: true, use_lastname: true } });

export const userFullName = (user) => (user ? `${user.use_name} ${user.use_lastname}`.trim() : null);
