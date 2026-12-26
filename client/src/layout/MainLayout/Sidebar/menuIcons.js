// Íconos del menú: tbl_pages.pag_icon guarda el nombre; aquí se registra el componente.
// Un módulo nuevo con un ícono nuevo lo agrega aquí.
import Badge from '@mui/icons-material/Badge';
import CalendarMonth from '@mui/icons-material/CalendarMonth';
import Category from '@mui/icons-material/Category';
import Dashboard from '@mui/icons-material/Dashboard';
import Domain from '@mui/icons-material/Domain';
import EventSeat from '@mui/icons-material/EventSeat';
import Folder from '@mui/icons-material/Folder';
import Home from '@mui/icons-material/Home';
import Inventory2 from '@mui/icons-material/Inventory2';
import LocalShipping from '@mui/icons-material/LocalShipping';
import NotificationsActive from '@mui/icons-material/NotificationsActive';
import People from '@mui/icons-material/People';
import MedicalServices from '@mui/icons-material/MedicalServices';
import Place from '@mui/icons-material/Place';
import PointOfSale from '@mui/icons-material/PointOfSale';
import ReceiptLong from '@mui/icons-material/ReceiptLong';
import RequestQuote from '@mui/icons-material/RequestQuote';
import Pets from '@mui/icons-material/Pets';
import Schedule from '@mui/icons-material/Schedule';
import Security from '@mui/icons-material/Security';
import Settings from '@mui/icons-material/Settings';
import Store from '@mui/icons-material/Store';
import SwapVert from '@mui/icons-material/SwapVert';
import Vaccines from '@mui/icons-material/Vaccines';
import WhatsApp from '@mui/icons-material/WhatsApp';

const MENU_ICONS = {
  Badge,
  CalendarMonth,
  Category,
  Dashboard,
  Domain,
  EventSeat,
  Folder,
  Home,
  Inventory2,
  LocalShipping,
  NotificationsActive,
  People,
  MedicalServices,
  Place,
  PointOfSale,
  ReceiptLong,
  RequestQuote,
  Pets,
  Schedule,
  Security,
  Settings,
  Store,
  SwapVert,
  Vaccines,
  WhatsApp
};

export const menuIcon = (name) => MENU_ICONS[name] ?? Folder;
