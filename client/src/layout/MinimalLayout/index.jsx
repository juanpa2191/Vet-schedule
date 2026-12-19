// Layout público (login): fondo de pétalos sobre el degradado de marca, como el login de Dandelion.
import { Outlet } from 'react-router-dom';
import { Box } from '@mui/material';
import { brandGradient } from 'themes/brandGradient';

export default function MinimalLayout() {
  return (
    <Box
      component="main"
      sx={(theme) => ({
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        p: 2,
        backgroundImage: `url(/images/petal_bg.svg), ${brandGradient(theme)}`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundAttachment: 'fixed'
      })}
    >
      <Outlet />
    </Box>
  );
}
