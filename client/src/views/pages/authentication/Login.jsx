// Login con la tarjeta de Dandelion. Mismo mensaje para cualquier fallo (lo decide el servidor, DEC-003).
import { useState } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Alert, Box, Button, Paper, Stack, Typography } from '@mui/material';
import LoginIcon from '@mui/icons-material/Login';
import { APP_NAME } from 'config';
import useAuth from 'hooks/useAuth';
import GenericFormSection from 'ui-component/extended/GenericFormSection';
import { apiErrorMessage } from 'services/ToastService';

const FIELDS = [
  { name: 'email', label: 'Correo', type: 'email', autoComplete: 'username', rules: { required: 'El correo es requerido.' } },
  {
    name: 'password',
    label: 'Contraseña',
    type: 'password',
    autoComplete: 'current-password',
    rules: { required: 'La contraseña es requerida.' }
  }
];

export default function Login() {
  const { login, isLoggedIn, initializing } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const methods = useForm({ defaultValues: { email: '', password: '' } });
  const [error, setError] = useState(null);
  const from = location.state?.from?.pathname || '/dashboard';

  if (!initializing && isLoggedIn) return <Navigate to={from} replace />;

  const onSubmit = methods.handleSubmit(async ({ email, password }) => {
    setError(null);
    try {
      const ok = await login(email.trim(), password);
      if (ok) navigate(from, { replace: true });
      else setError('No se pudo iniciar la sesión. Intenta de nuevo.');
    } catch (err) {
      setError(apiErrorMessage(err, 'No se pudo iniciar la sesión.'));
    }
  });

  return (
    <Paper sx={{ width: '100%', maxWidth: 440, p: { xs: 3, sm: 5 }, textAlign: 'center', boxShadow: 12 }}>
      <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', justifyContent: 'center', mb: 3 }}>
        <Box component="img" src="/images/logo.svg" alt="" sx={{ width: 34 }} />
        <Typography variant="h4" component="span" sx={{ fontWeight: 600 }}>
          {APP_NAME}
        </Typography>
      </Stack>
      <Typography variant="h1" sx={{ fontSize: '1.5rem', fontWeight: 700, color: 'primary.dark', mb: 0.5 }}>
        Iniciar sesión
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
        Ingresa con tu correo y contraseña.
      </Typography>
      <FormProvider {...methods}>
        <Box component="form" noValidate onSubmit={onSubmit} sx={{ textAlign: 'left' }}>
          {error && (
            <Alert severity="error" sx={{ mb: 2 }} role="alert">
              {error}
            </Alert>
          )}
          <GenericFormSection fields={FIELDS} disabled={methods.formState.isSubmitting} />
          <Button
            type="submit"
            variant="contained"
            size="large"
            fullWidth
            startIcon={<LoginIcon />}
            disabled={methods.formState.isSubmitting}
            sx={{ mt: 3 }}
          >
            {methods.formState.isSubmitting ? 'Ingresando…' : 'Ingresar'}
          </Button>
        </Box>
      </FormProvider>
    </Paper>
  );
}
