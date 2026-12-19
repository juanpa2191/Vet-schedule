import PropTypes from 'prop-types';
import { useMemo } from 'react';
import { CssBaseline, StyledEngineProvider } from '@mui/material';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import config from 'config';
import { darkPalette, lightPalette } from './palette';
import componentsOverrides from './overrides';

// Tipografía densa (DESIGN_SYSTEM): cuerpo de 14 px, Open Sans como Dandelion.
const typography = {
  fontFamily: config.fontFamily,
  fontSize: 14,
  h1: { fontSize: '2rem', fontWeight: 700 },
  h2: { fontSize: '1.5rem', fontWeight: 700 },
  h3: { fontSize: '1.25rem', fontWeight: 600 },
  h4: { fontSize: '1.125rem', fontWeight: 700 },
  h5: { fontSize: '1rem', fontWeight: 600 },
  h6: { fontSize: '0.875rem', fontWeight: 600 },
  subtitle1: { fontSize: '0.875rem', fontWeight: 600 },
  subtitle2: { fontSize: '0.75rem', fontWeight: 600 },
  body1: { fontSize: '0.875rem' },
  body2: { fontSize: '0.875rem' },
  caption: { fontSize: '0.75rem' },
  button: { fontWeight: 600, textTransform: 'none' }
};

/** Tema con los dos esquemas de color (DEC-029). El modo lo cambia useColorScheme().setMode. */
export default function ThemeCustomization({ children }) {
  const theme = useMemo(() => {
    const base = createTheme({
      cssVariables: { colorSchemeSelector: 'data-color-scheme' },
      colorSchemes: { light: { palette: lightPalette }, dark: { palette: darkPalette } },
      shape: { borderRadius: config.borderRadius },
      typography,
      mixins: { toolbar: { minHeight: config.headerHeight } }
    });
    return createTheme(base, { components: componentsOverrides(base) });
  }, []);

  return (
    <StyledEngineProvider injectFirst>
      <ThemeProvider theme={theme} defaultMode="light" disableTransitionOnChange>
        <CssBaseline enableColorScheme />
        {children}
      </ThemeProvider>
    </StyledEngineProvider>
  );
}

ThemeCustomization.propTypes = { children: PropTypes.node };
