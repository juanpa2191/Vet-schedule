// Sidebar de Dandelion: translúcido con desenfoque, marca arriba, tarjeta del usuario, el menú y, fijo abajo,
// el usuario con "Cerrar sesión".
// Permanente desde lg (ancho completo o mini); temporal en pantallas chicas.
import PropTypes from 'prop-types';
import { Avatar, Box, Drawer, Stack, Typography, useMediaQuery } from '@mui/material';
import { Link } from 'react-router-dom';
import config, { APP_NAME } from 'config';
import useAuth from 'hooks/useAuth';
import { initials } from 'utils/initials';
import { SOFT_SHADOW } from 'themes/overrides';
import MenuList from './MenuList';
import SidebarFooter from './SidebarFooter';

function SidebarContent({ menu, collapsed, onNavigate }) {
  const { user } = useAuth();
  return (
    <Box
      sx={(theme) => ({
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        // Translúcido sobre la banda de color, en los dos modos.
        bgcolor: `color-mix(in srgb, ${theme.vars.palette.background.paper} 90%, transparent)`,
        backdropFilter: 'saturate(180%) blur(20px)',
        boxShadow: SOFT_SHADOW
      })}
    >
      <Box
        component={Link}
        to="/dashboard"
        sx={{
          height: config.headerHeight,
          display: 'grid',
          // La tercera columna, vacía, compensa el logo: el nombre queda centrado con la tarjeta del usuario.
          gridTemplateColumns: collapsed ? '30px' : '30px 1fr 30px',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 1.25,
          px: 1,
          textDecoration: 'none',
          color: 'text.primary',
          flexShrink: 0
        }}
      >
        <Box component="img" src="/images/logo.svg" alt="" sx={{ width: 30 }} />
        {!collapsed && (
          <Typography variant="h5" component="span" sx={{ fontWeight: 600, textAlign: 'center' }}>
            {APP_NAME}
          </Typography>
        )}
      </Box>
      {!collapsed && user && (
        <Stack spacing={1} sx={{ alignItems: 'center', textAlign: 'center', px: 2, py: 2 }}>
          <Avatar
            sx={(theme) => ({
              width: 64,
              height: 64,
              fontSize: 24,
              bgcolor: 'primary.main',
              color: 'primary.contrastText',
              boxShadow: `0 2px 20px -5px ${theme.vars.palette.primary.main}`
            })}
          >
            {initials(user.name, user.lastname)}
          </Avatar>
          <Box sx={{ minWidth: 0, width: '100%' }}>
            <Typography variant="subtitle1" noWrap>
              {user.name} {user.lastname}
            </Typography>
            <Typography variant="caption" color="text.secondary" noWrap component="p">
              {user.profileName}
            </Typography>
          </Box>
        </Stack>
      )}
      <Box sx={{ flex: 1, overflowY: 'auto', pb: 3 }}>
        <MenuList menu={menu} collapsed={collapsed} onNavigate={onNavigate} />
      </Box>
      <SidebarFooter collapsed={collapsed} />
    </Box>
  );
}

SidebarContent.propTypes = { menu: PropTypes.array.isRequired, collapsed: PropTypes.bool, onNavigate: PropTypes.func };

export default function Sidebar({ open, onClose, menu }) {
  const isDesktop = useMediaQuery((theme) => theme.breakpoints.up('lg'));

  if (!isDesktop) {
    return (
      <Drawer
        variant="temporary"
        open={open}
        onClose={onClose}
        ModalProps={{ keepMounted: true }}
        slotProps={{ paper: { sx: { width: config.drawerWidth, border: 'none' } } }}
      >
        <SidebarContent menu={menu} onNavigate={onClose} />
      </Drawer>
    );
  }

  const width = open ? config.drawerWidth : config.miniDrawerWidth;
  return (
    <Drawer
      variant="permanent"
      sx={{ width, flexShrink: 0, transition: (theme) => theme.transitions.create('width') }}
      slotProps={{
        paper: {
          sx: {
            width,
            border: 'none',
            bgcolor: 'transparent',
            overflowX: 'hidden',
            transition: (theme) => theme.transitions.create('width')
          }
        }
      }}
    >
      <SidebarContent menu={menu} collapsed={!open} />
    </Drawer>
  );
}

Sidebar.propTypes = { open: PropTypes.bool.isRequired, onClose: PropTypes.func.isRequired, menu: PropTypes.array.isRequired };
