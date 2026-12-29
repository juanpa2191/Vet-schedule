// Paleta "Mint" de Dandelion (blueCyanTheme) en los dos modos (DEC-029). Las claves son las mismas
// en claro y oscuro: un componente que usa claves de la paleta funciona en ambos sin cambios.
// Nunca un hex en un componente (DESIGN_SYSTEM, "Tokens").
//
// Ajustes de accesibilidad respecto del original (WCAG AA, 4,5:1 para texto; DEC-038): primary.main
// #0277BD en lugar de #039BE5 (texto blanco de los botones), banda de marca un tono más oscura,
// warning.main #B45309 en claro y error.main #FF7B72 en oscuro (texto de los chips de estado).

export const lightPalette = {
  primary: { light: '#E1F5FE', main: '#0277BD', dark: '#01579B', contrastText: '#FFFFFF' },
  secondary: { light: '#E0F7FA', main: '#00838F', dark: '#006064', contrastText: '#FFFFFF' },
  success: { light: '#E8F5E9', main: '#2E7D32', dark: '#1B5E20', contrastText: '#FFFFFF' },
  // #B45309 y no el naranja de MUI (#ED6C02, ~3,4:1): el chip "Inactivo" es texto sobre blanco.
  warning: { light: '#FFF8E1', main: '#B45309', dark: '#92400E', contrastText: '#FFFFFF' },
  error: { light: '#FFEBEE', main: '#D32F2F', dark: '#C62828', contrastText: '#FFFFFF' },
  // Franja de semáforo de las tarjetas del teléfono (DEC-053): solo color de fondo, nunca de texto.
  signal: { success: '#2E7D32', warning: '#F9A825', error: '#D32F2F' },
  info: { light: '#E1F5FE', main: '#0277BD', dark: '#01579B', contrastText: '#FFFFFF' },
  background: { default: '#FAFAFA', paper: '#FFFFFF' },
  text: { primary: 'rgba(0, 0, 0, 0.87)', secondary: 'rgba(0, 0, 0, 0.6)' },
  divider: 'rgba(0, 0, 0, 0.08)',
  // Degradado Mint de Dandelion oscurecido un tono (#039BE5→#00BCD4 daba 3,1:1 y 2,3:1 con texto
  // blanco): el título del header va en blanco sobre la banda y debe cumplir 4,5:1.
  brand: { start: '#0277BD', end: '#00838F', contrastText: '#FFFFFF' }
};

export const darkPalette = {
  primary: { light: '#0B2A3A', main: '#4FC3F7', dark: '#B3E5FC', contrastText: '#062130' },
  secondary: { light: '#0A2E31', main: '#4DD0E1', dark: '#B2EBF2', contrastText: '#062126' },
  success: { light: '#11291A', main: '#66BB6A', dark: '#C8E6C9', contrastText: '#0B1F0F' },
  warning: { light: '#2E2410', main: '#FFA726', dark: '#FFE0B2', contrastText: '#241500' },
  error: { light: '#331515', main: '#FF7B72', dark: '#FFCDD2', contrastText: '#240606' },
  signal: { success: '#66BB6A', warning: '#FFD54F', error: '#FF7B72' },
  info: { light: '#0B2A3A', main: '#4FC3F7', dark: '#B3E5FC', contrastText: '#062130' },
  background: { default: '#303030', paper: '#292929' },
  text: { primary: '#FFFFFF', secondary: 'rgba(255, 255, 255, 0.7)' },
  divider: 'rgba(255, 255, 255, 0.12)',
  brand: { start: '#015A85', end: '#006E7C', contrastText: '#FFFFFF' }
};
