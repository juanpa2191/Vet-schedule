// Inicio: bienvenida y accesos a los módulos que el usuario puede ver (los mismos del menú).
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Card, CardActionArea, CardContent, Chip, Grid, Stack, Typography } from '@mui/material';
import HomeIcon from '@mui/icons-material/Home';
import { getHealthAPI, getMenuAPI } from 'api/requests/generalApi';
import useAuth from 'hooks/useAuth';
import useCanDo from 'hooks/useCanDo';
import { menuIcon } from 'layout/MainLayout/Sidebar/menuIcons';
import MainCard from 'ui-component/cards/MainCard';
import { apiErrorMessage, showError } from 'services/ToastService';
import FailedReminders from './components/FailedReminders';
import InventoryAlerts from './components/InventoryAlerts';
import MyOpenRecords from './components/MyOpenRecords';
import WaitingRoomSummary from './components/WaitingRoomSummary';

export default function DashboardPage() {
  const { user } = useAuth();
  const canDo = useCanDo();
  const [menu, setMenu] = useState([]);
  const [health, setHealth] = useState(null);

  useEffect(() => {
    getMenuAPI()
      .then(({ data }) => setMenu(data))
      .catch((err) => showError(apiErrorMessage(err, 'No se pudo cargar el inicio.')));
    getHealthAPI()
      .then(({ data }) => setHealth(data.database === 'ok'))
      .catch(() => setHealth(false));
  }, []);

  const modules = menu.flatMap((group) =>
    group.children.filter((item) => item.url !== '/dashboard').map((item) => ({ ...item, group: group.title }))
  );

  return (
    <MainCard
      hideTitleOnMobile
      icon={HomeIcon}
      title={`Hola, ${user?.name ?? ''}`}
      description="Estos son los módulos a los que tienes acceso."
      actions={
        health !== null && (
          <Chip
            color={health ? 'success' : 'error'}
            variant="outlined"
            label={health ? 'Servidor y base de datos en línea' : 'Base de datos sin conexión'}
          />
        )
      }
    >
      {canDo('clinical.appointments.view') && <WaitingRoomSummary />}
      {canDo('clinical.clinicalRecords.view') && <MyOpenRecords />}
      {canDo('inventory.products.view') && <InventoryAlerts />}
      {canDo('clinical.reminders.resend') && <FailedReminders />}
      {modules.length === 0 ? (
        <Typography color="text.secondary">Todavía no tienes módulos asignados. Pide acceso a un administrador.</Typography>
      ) : (
        <Grid container spacing={2}>
          {modules.map((item) => {
            const Icon = menuIcon(item.icon);
            return (
              <Grid key={item.id} size={{ xs: 12, sm: 6, md: 4 }}>
                <Card variant="outlined" sx={{ height: '100%' }}>
                  <CardActionArea component={Link} to={item.url} sx={{ height: '100%' }}>
                    <CardContent>
                      <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
                        <Icon color="primary" />
                        <div>
                          <Typography variant="subtitle1">{item.title}</Typography>
                          <Typography variant="caption" color="text.secondary">
                            {item.group}
                          </Typography>
                        </div>
                      </Stack>
                    </CardContent>
                  </CardActionArea>
                </Card>
              </Grid>
            );
          })}
        </Grid>
      )}
    </MainCard>
  );
}
