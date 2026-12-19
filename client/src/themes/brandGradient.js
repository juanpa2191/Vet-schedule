// Degradado de marca de Dandelion (-45°), con las claves del tema activo.
export const brandGradient = (theme) =>
  `linear-gradient(-45deg, ${theme.vars.palette.brand.start} 0%, ${theme.vars.palette.brand.start} 33%, ${theme.vars.palette.brand.end} 100%)`;
