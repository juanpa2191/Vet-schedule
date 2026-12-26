// Menú armado desde GET /app/get_menu (tbl_pages filtradas por permiso). Estilo Dandelion: títulos
// de grupo en mayúscula pequeña y ítems con el borde derecho redondeado. Algunas páginas muestran un
// contador junto al ícono (menuBadges.js), por ejemplo las conversaciones de WhatsApp sin leer.
import PropTypes from 'prop-types';
import { NavLink } from 'react-router-dom';
import { Badge, List, ListItemButton, ListItemIcon, ListItemText, ListSubheader } from '@mui/material';
import { useMenuBadges } from './menuBadges';
import { menuIcon } from './menuIcons';

export default function MenuList({ menu, collapsed, onNavigate }) {
  const badges = useMenuBadges(menu);
  return (
    <nav aria-label="Menú principal">
      {menu.map((group) => (
        <List
          key={group.id}
          dense
          subheader={
            !collapsed && (
              <ListSubheader
                component="div"
                disableSticky
                sx={{
                  fontSize: 10,
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: 1,
                  color: 'secondary.main',
                  pl: 3,
                  lineHeight: '28px',
                  mt: 2
                }}
              >
                {group.title}
              </ListSubheader>
            )
          }
        >
          {group.children.map((item) => {
            const Icon = menuIcon(item.icon);
            const badge = badges[item.url];
            return (
              <ListItemButton
                key={item.id}
                component={NavLink}
                to={item.url}
                onClick={onNavigate}
                title={collapsed ? item.title : undefined}
                aria-label={badge ? `${item.title}, ${badge.label}` : undefined}
                sx={(theme) => ({
                  my: 0.5,
                  mr: 1.5,
                  pl: collapsed ? 2.5 : 3,
                  borderRadius: `0 ${theme.spacing(3)} ${theme.spacing(3)} 0`,
                  '&.active': {
                    bgcolor: `rgba(${theme.vars.palette.primary.mainChannel} / 0.16)`,
                    '& .MuiListItemIcon-root, & .MuiListItemText-primary': { color: 'primary.dark', fontWeight: 700 },
                    ...theme.applyStyles('dark', {
                      bgcolor: `rgba(${theme.vars.palette.primary.mainChannel} / 0.24)`,
                      '& .MuiListItemIcon-root, & .MuiListItemText-primary': { color: 'primary.main' }
                    })
                  }
                })}
              >
                <ListItemIcon sx={{ minWidth: 40 }}>
                  {badge ? (
                    <Badge color="error" badgeContent={badge.count} max={99}>
                      <Icon fontSize="small" />
                    </Badge>
                  ) : (
                    <Icon fontSize="small" />
                  )}
                </ListItemIcon>
                {!collapsed && <ListItemText primary={item.title} slotProps={{ primary: { noWrap: true } }} />}
              </ListItemButton>
            );
          })}
        </List>
      ))}
    </nav>
  );
}

MenuList.propTypes = { menu: PropTypes.array.isRequired, collapsed: PropTypes.bool, onNavigate: PropTypes.func };
