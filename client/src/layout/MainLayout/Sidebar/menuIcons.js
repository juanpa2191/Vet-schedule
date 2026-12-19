// Íconos del menú: tbl_pages.pag_icon guarda el nombre; aquí se registra el componente.
// Un módulo nuevo con un ícono nuevo lo agrega aquí.
import Badge from '@mui/icons-material/Badge';
import Dashboard from '@mui/icons-material/Dashboard';
import Folder from '@mui/icons-material/Folder';
import Home from '@mui/icons-material/Home';
import People from '@mui/icons-material/People';
import Security from '@mui/icons-material/Security';
import Settings from '@mui/icons-material/Settings';
import Store from '@mui/icons-material/Store';

const MENU_ICONS = { Badge, Dashboard, Folder, Home, People, Security, Settings, Store };

export const menuIcon = (name) => MENU_ICONS[name] ?? Folder;
