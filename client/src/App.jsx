import { RouterProvider } from 'react-router-dom';
import { ToastContainer } from 'react-toastify';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import { esES } from '@mui/x-date-pickers/locales';
import { es } from 'date-fns/locale';
import ThemeCustomization from 'themes';
import { AuthProvider } from 'contexts/AuthContext';
import { ConfirmProvider } from 'contexts/ConfirmContext';
import useAuth from 'hooks/useAuth';
import router from 'routes';

function Toasts() {
  const { themeMode } = useAuth();
  return <ToastContainer position="top-right" autoClose={4000} newestOnTop theme={themeMode === 'dark' ? 'dark' : 'light'} />;
}

// Textos de los selectores de fecha en español (DateField, DateTimeField, DateRangeField).
const PICKER_TEXTS = esES.components.MuiLocalizationProvider.defaultProps.localeText;

export default function App() {
  return (
    <ThemeCustomization>
      <LocalizationProvider dateAdapter={AdapterDateFns} adapterLocale={es} localeText={PICKER_TEXTS}>
        <AuthProvider>
          <ConfirmProvider>
            <RouterProvider router={router} />
            <Toasts />
          </ConfirmProvider>
        </AuthProvider>
      </LocalizationProvider>
    </ThemeCustomization>
  );
}
