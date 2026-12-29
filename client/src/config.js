// Configuración visual de la plantilla (Dandelion migrado a MUI 7). Los colores viven en themes/palette.js.
export const APP_NAME = import.meta.env.VITE_APP_NAME || 'Historia Clínica Veterinaria';

const config = {
  fontFamily: "'Open Sans', sans-serif",
  borderRadius: 8,
  // Radios de Dandelion: small 8, medium 12, big 20.
  rounded: { small: 8, medium: 12, big: 20 },
  drawerWidth: 240,
  miniDrawerWidth: 64,
  headerHeight: 64
};

export default config;
