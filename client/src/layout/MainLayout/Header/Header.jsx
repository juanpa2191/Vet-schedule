// Header flotante de Dandelion: transparente sobre la banda y con el degradado de marca al bajar.
import PropTypes from 'prop-types';
import { useEffect, useState } from 'react';
import { AppBar, Box, Fab, IconButton, Toolbar, Tooltip, Typography } from '@mui/material';
import MenuIcon from '@mui/icons-material/Menu';
import DarkModeIcon from '@mui/icons-material/DarkMode';
import LightModeIcon from '@mui/icons-material/LightMode';
import useAuth from 'hooks/useAuth';
import { brandGradient } from 'themes/brandGradient';
import UserMenu from './UserMenu';

export default function Header({ onToggleSidebar, title }) {
  const { themeMode, changeThemeMode } = useAuth();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 30);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const isDark = themeMode === 'dark';

  return (
    <AppBar
      position="sticky"
      color="transparent"
      elevation={0}
      sx={(theme) => ({
        top: 0,
        backgroundImage: scrolled ? brandGradient(theme) : 'none',
        boxShadow: scrolled ? theme.shadows[3] : 'none',
        color: 'brand.contrastText',
        transition: theme.transitions.create(['box-shadow', 'background-image'])
      })}
    >
      <Toolbar sx={{ gap: 1.5 }}>
        <Fab
          size="small"
          onClick={onToggleSidebar}
          aria-label="Abrir o cerrar el menú"
          sx={{ bgcolor: 'background.paper', color: 'primary.main', boxShadow: 'none' }}
        >
          <MenuIcon />
        </Fab>
        <Typography
          variant="h5"
          component="p"
          noWrap
          sx={{ flex: 1, opacity: scrolled ? 1 : 0, transition: 'opacity .3s ease' }}
          aria-hidden={!scrolled}
        >
          {title}
        </Typography>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Tooltip title={isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}>
            <IconButton
              color="inherit"
              onClick={() => changeThemeMode(isDark ? 'light' : 'dark')}
              aria-label={isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
            >
              {isDark ? <LightModeIcon /> : <DarkModeIcon />}
            </IconButton>
          </Tooltip>
          <UserMenu />
        </Box>
      </Toolbar>
    </AppBar>
  );
}

Header.propTypes = { onToggleSidebar: PropTypes.func.isRequired, title: PropTypes.string };
