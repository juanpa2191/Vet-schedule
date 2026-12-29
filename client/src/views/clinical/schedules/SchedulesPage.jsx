// Horarios (ADR-0019): el horario de la clínica y sus cierres, el de cada veterinario con sus ausencias,
// los festivos de Colombia y las citas que quedaron por fuera de un cambio. Móvil primero (DEC-040):
// pestañas desplazables y una columna.
import { useState } from 'react';
import { Box, Tab, Tabs } from '@mui/material';
import ScheduleIcon from '@mui/icons-material/Schedule';
import useCanDo from 'hooks/useCanDo';
import MainCard from 'ui-component/cards/MainCard';
import ClinicHoursTab from './components/ClinicHoursTab';
import HolidaysTab from './components/HolidaysTab';
import OutOfScheduleTab from './components/OutOfScheduleTab';
import VetScheduleTab from './components/VetScheduleTab';

const TABS = [
  { value: 'clinic', label: 'Clínica' },
  { value: 'vets', label: 'Veterinarios' },
  { value: 'holidays', label: 'Festivos' },
  { value: 'review', label: 'Por revisar' }
];

export default function SchedulesPage() {
  const canDo = useCanDo();
  const [tab, setTab] = useState('clinic');

  return (
    <MainCard icon={ScheduleIcon} title="Horarios" description="Cuándo atiende la clínica y cada veterinario. La agenda solo ofrece horas dentro de este horario." hideTitleOnMobile>
      <Box sx={{ borderBottom: 1, borderColor: 'divider', mb: 3 }}>
        <Tabs value={tab} onChange={(_event, next) => setTab(next)} variant="scrollable" allowScrollButtonsMobile aria-label="Secciones de horarios">
          {TABS.map((item) => (
            <Tab key={item.value} value={item.value} label={item.label} sx={{ minHeight: 48 }} />
          ))}
        </Tabs>
      </Box>
      {tab === 'clinic' && <ClinicHoursTab canEdit={canDo('clinical.schedules.editClinic')} />}
      {tab === 'vets' && <VetScheduleTab canEditAny={canDo('clinical.schedules.editVet')} canEditOwn={canDo('clinical.schedules.editOwn')} />}
      {tab === 'holidays' && <HolidaysTab />}
      {tab === 'review' && <OutOfScheduleTab />}
    </MainCard>
  );
}
