export const initials = (name = '', lastname = '') => `${name.trim()[0] ?? ''}${lastname.trim()[0] ?? ''}`.toUpperCase() || '?';
