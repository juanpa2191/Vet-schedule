// Layout autenticado (estilo "left-sidebar" de Dandelion): sidebar, header flotante, banda de color
// y el título de la página en el header, sin migas de pan (DEC-054). El menú sale de GET /app/get_menu.
// Con contraseña temporal (ADR-0015) no se monta la página: solo el cambio obligatorio de contraseña.
import { useEffect, useMemo, useState } from 'react';
import { Outlet, useLocation, useMatches } from 'react-router-dom';
import { Box, Typography, useMediaQuery } from '@mui/material';
import { getMenuAPI } from 'api/requests/generalApi';
import useAuth from 'hooks/useAuth';
import { apiErrorMessage, showError } from 'services/ToastService';
import { APP_NAME } from 'config';
import OfflineNotice from 'ui-component/extended/OfflineNotice';
import ForcedPasswordChange from 'views/account/ForcedPasswordChange';
import Decoration from './Decoration';
import Header from './Header/Header';
import Sidebar from './Sidebar/Sidebar';

// El h1 de la página no se ve (el título está en el header y en la tarjeta), pero lo leen los lectores de pantalla.
const SCREEN_READER_ONLY = {
  position: 'absolute',
  width: '1px',
  height: '1px',
  overflow: 'hidden',
  clipPath: 'inset(50%)',
  whiteSpace: 'nowrap'
};

const findInMenu = (menu, pathname) =>
  menu.flatMap((group) => group.children).find((child) => pathname === child.url || pathname.startsWith(`${child.url}/`));

export default function MainLayout() {
  const isDesktop = useMediaQuery((theme) => theme.breakpoints.up('lg'));
  const { user } = useAuth();
  const mustChangePassword = Boolean(user?.mustChangePassword);
  // Un estado por modo: el del escritorio (ancho completo o mini) no abre el cajón del teléfono.
  // Con uno solo, al pasar de escritorio a teléfono el cajón temporal se montaba abierto un
  // instante y dejaba el body con overflow: hidden (sin scroll) aunque ya no se viera.
  const [desktopOpen, setDesktopOpen] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const open = isDesktop ? desktopOpen : mobileOpen;
  const setOpen = isDesktop ? setDesktopOpen : setMobileOpen;
  const [menu, setMenu] = useState([]);
  const { pathname } = useLocation();
  const matches = useMatches();

  useEffect(() => {
    if (isDesktop) setMobileOpen(false);
  }, [isDesktop]);

  useEffect(() => {
    getMenuAPI()
      .then(({ data }) => setMenu(data))
      .catch((err) => showError(apiErrorMessage(err, 'No se pudo cargar el menú.')));
  }, []);

  const routeTitle = [...matches].reverse().find((match) => match.handle?.title)?.handle.title;
  const menuItem = useMemo(() => findInMenu(menu, pathname), [menu, pathname]);
  const title = routeTitle ?? menuItem?.title ?? '';

  useEffect(() => {
    document.title = title ? `${title} · ${APP_NAME}` : APP_NAME;
  }, [title]);

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh' }}>
      <Decoration />
      <Sidebar open={open} onClose={() => setOpen(false)} menu={menu} />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Header onToggleSidebar={() => setOpen((v) => !v)} title={title} />
        <Box component="main" id="main-content" sx={{ px: { xs: 1, sm: 2, lg: 3 }, pt: 1, pb: 4 }}>
          <OfflineNotice />
          <Typography variant="h1" sx={SCREEN_READER_ONLY}>
            {title}
          </Typography>
          {!mustChangePassword && <Outlet />}
        </Box>
      </Box>
      <ForcedPasswordChange />
    </Box>
  );
}
