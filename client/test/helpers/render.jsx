// Render de componentes con los mismos proveedores que la app (tema con variables CSS y fechas en
// español) y, para los campos, dentro de un formulario de react-hook-form.
import PropTypes from 'prop-types';
import { render } from '@testing-library/react';
import { FormProvider, useForm } from 'react-hook-form';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import { es } from 'date-fns/locale';
import ThemeCustomization from 'themes';

export function AppProviders({ children }) {
  return (
    <ThemeCustomization>
      <LocalizationProvider dateAdapter={AdapterDateFns} adapterLocale={es}>
        {children}
      </LocalizationProvider>
    </ThemeCustomization>
  );
}

AppProviders.propTypes = { children: PropTypes.node };

export const renderWithProviders = (ui) => render(ui, { wrapper: AppProviders });

/** Renderiza `ui` dentro de un formulario. `form.values()` da los valores; `form.submit()` valida. */
export const renderInForm = (ui, { defaultValues = {}, mode = 'onBlur' } = {}) => {
  const form = {};
  function Harness() {
    const methods = useForm({ defaultValues, mode });
    form.values = () => methods.getValues();
    form.submit = () => methods.trigger();
    form.methods = methods;
    return (
      <FormProvider {...methods}>
        <form noValidate>{ui}</form>
      </FormProvider>
    );
  }
  const view = renderWithProviders(<Harness />);
  return { ...view, form };
};
