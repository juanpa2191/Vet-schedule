// Overrides de componentes con el carácter de Dandelion: tarjetas redondeadas con sombra suave,
// botones redondeados, tablas y campos compactos (DESIGN_SYSTEM, "Espaciado, forma y elevación").
import config from 'config';

export const SOFT_SHADOW = '0 10px 15px -5px rgba(62, 57, 107, 0.07)';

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
        root: { borderRadius: config.rounded.big, fontWeight: 600, paddingInline: theme.spacing(2) },
        sizeSmall: { padding: '5px 12px' }
      }
    },
    MuiIconButton: { styleOverrides: { root: { borderRadius: config.rounded.small } } },
    MuiTextField: { defaultProps: { size: 'small', fullWidth: true } },
    MuiFormControl: { defaultProps: { size: 'small' } },
    MuiOutlinedInput: { styleOverrides: { root: { borderRadius: config.borderRadius } } },
    // Los campos de fecha (MUI X) no heredan MuiTextField: mismo alto y radio que el resto.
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
