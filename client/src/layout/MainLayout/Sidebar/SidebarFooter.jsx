// Pie del menú izquierdo: separación, el usuario con su correo y "Cerrar sesión". Queda fijo abajo, fuera del
// scroll del menú. Con el menú mini muestra solo el botón, con su nombre en el tooltip.
import PropTypes from 'prop-types';
import { Avatar, Box, Divider, ListItemButton, ListItemIcon, ListItemText, Stack, Tooltip, Typography } from '@mui/material';
import LogoutIcon from '@mui/icons-material/Logout';
import useAuth from 'hooks/useAuth';
import useLogout from 'hooks/useLogout';
import { initials } from 'utils/initials';

const LOGOUT_LABEL = 'Cerrar sesión';

export default function SidebarFooter({ collapsed }) {
  const { user } = useAuth();
  const logout = useLogout();
  if (!user) return null;

  const button = (
    <ListItemButton
      onClick={logout}
      aria-label={LOGOUT_LABEL}
      sx={(theme) => ({
        mr: collapsed ? 0 : 1.5,
        pl: collapsed ? 2.5 : 3,
        borderRadius: collapsed ? 0 : `0 ${theme.spacing(3)} ${theme.spacing(3)} 0`,
        color: 'error.main',
        '&:hover': { bgcolor: `rgba(${theme.vars.palette.error.mainChannel} / 0.08)` }
      })}
    >
      <ListItemIcon sx={{ minWidth: 40, color: 'inherit' }}>
        <LogoutIcon fontSize="small" />
      </ListItemIcon>
      {!collapsed && <ListItemText primary={LOGOUT_LABEL} slotProps={{ primary: { fontWeight: 600 } }} />}
    </ListItemButton>
  );

  return (
    <Box sx={{ flexShrink: 0, pb: 1.5 }}>
      <Divider sx={{ mb: 1 }} />
      {!collapsed && (
        <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', px: 3, py: 1, minWidth: 0 }}>
          <Avatar sx={{ width: 32, height: 32, fontSize: 13, fontWeight: 700, bgcolor: 'primary.main', color: 'primary.contrastText' }}>
            {initials(user.name, user.lastname)}
          </Avatar>
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="subtitle2" noWrap>
              {user.name} {user.lastname}
            </Typography>
            <Typography variant="caption" color="text.secondary" noWrap component="p">
              {user.email}
            </Typography>
          </Box>
        </Stack>
      )}
      {collapsed ? (
        <Tooltip title={`${LOGOUT_LABEL} (${user.name} ${user.lastname})`} placement="right">
          {button}
        </Tooltip>
      ) : (
        button
      )}
    </Box>
  );
}

SidebarFooter.propTypes = { collapsed: PropTypes.bool };
