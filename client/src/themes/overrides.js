// Overrides de componentes con el carácter de Dandelion: tarjetas redondeadas con sombra suave,
// botones redondeados, tablas y campos compactos (DESIGN_SYSTEM, "Espaciado, forma y elevación").
import config from 'config';

export const SOFT_SHADOW = '0 10px 15px -5px rgba(62, 57, 107, 0.07)';

// Áreas táctiles de 44 px en pantallas táctiles (DESIGN_SYSTEM, "Objetivos táctiles de 44 px").
const COARSE = '@media (pointer: coarse)';
// Agranda la zona que recibe el toque sin mover el diseño: un pseudo-elemento invisible de 44 × 44
// centrado sobre el botón (el ButtonBase ya es position: relative). Para íconos y botones pequeños
// dentro de campos, tablas y barras, donde un alto visible de 44 descuadraría la fila.
const TOUCH_AREA = {
  [COARSE]: {
    '&::after': {
      content: '""',
      position: 'absolute',
      top: '50%',
      left: '50%',
      width: '100%',
      height: '100%',
      minWidth: 44,
      minHeight: 44,
      transform: 'translate(-50%, -50%)'
    }
  }
};

export default function componentsOverrides(theme) {
  return {
    MuiPaper: {
      defaultProps: { elevation: 0 },
      styleOverrides: {
        rounded: { borderRadius: config.rounded.medium },
        root: { backgroundImage: 'none' }
      }
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        // Los botones medianos y grandes crecen a 44 px visibles; los pequeños, solo en su zona táctil.
        root: { borderRadius: config.rounded.big, fontWeight: 600, paddingInline: theme.spacing(2), [COARSE]: { minHeight: 44 } },
        sizeSmall: { padding: '5px 12px', [COARSE]: { minHeight: 'auto' }, ...TOUCH_AREA }
      }
    },
    MuiIconButton: { styleOverrides: { root: { borderRadius: config.rounded.small, ...TOUCH_AREA } } },
    MuiFab: { styleOverrides: { root: TOUCH_AREA } },
    MuiToggleButton: { styleOverrides: { root: TOUCH_AREA } },
    MuiCheckbox: { styleOverrides: { root: TOUCH_AREA } },
    MuiRadio: { styleOverrides: { root: TOUCH_AREA } },
    // Filas del menú lateral y de las listas: alto visible de 44 (una fila de 36 se toca mal).
    MuiListItemButton: { styleOverrides: { root: { [COARSE]: { minHeight: 44 } } } },
    MuiTextField: { defaultProps: { size: 'small', fullWidth: true } },
    MuiFormControl: { defaultProps: { size: 'small' } },
    MuiOutlinedInput: { styleOverrides: { root: { borderRadius: config.borderRadius } } },
    // Calendarios (@mui/x-date-pickers): su campo no es un TextField; se le da el mismo tamaño y borde.
    MuiPickersTextField: { defaultProps: { size: 'small', fullWidth: true } },
    MuiPickersOutlinedInput: { styleOverrides: { root: { borderRadius: config.borderRadius } } },
    MuiTable: { defaultProps: { size: 'small' } },
    MuiTableCell: {
      styleOverrides: {
        head: { fontWeight: 600, color: theme.vars.palette.text.secondary, whiteSpace: 'nowrap' },
        root: { borderColor: theme.vars.palette.divider }
      }
    },
    MuiChip: { styleOverrides: { root: { fontWeight: 600 } } },
    MuiTooltip: { defaultProps: { arrow: true } },
    MuiDialog: { styleOverrides: { paper: { borderRadius: config.rounded.medium } } },
    MuiDialogTitle: { styleOverrides: { root: { fontSize: '1.25rem', fontWeight: 600 } } },
    MuiTab: { styleOverrides: { root: { textTransform: 'none', fontWeight: 600, minHeight: 44 } } },
    MuiListSubheader: { styleOverrides: { root: { backgroundColor: 'transparent' } } }
  };
}
