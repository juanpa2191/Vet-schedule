// Recordatorios fallidos de las últimas 48 horas en el inicio (ADR-0018, decisión 11), para quien puede
// reenviarlos. Solo aparece si hay alguno; se reenvían desde Recordatorios.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, List, ListItem, ListItemText } from '@mui/material';
import { getRecentFailedRemindersAPI } from 'api/requests/remindersApi';
import SubCard from 'ui-component/cards/SubCard';
import { reminderStatusText } from 'views/clinical/reminders/remindersTerms';

export default function FailedReminders() {
  const [rows, setRows] = useState([]);

  useEffect(() => {
    getRecentFailedRemindersAPI()
      .then(({ data }) => setRows(data))
      .catch(() => setRows([]));
  }, []);

  if (rows.length === 0) return null;
  return (
    <SubCard
      title={rows.length === 1 ? 'Un recordatorio no se pudo enviar' : `${rows.length} recordatorios no se pudieron enviar`}
      action={
        <Button component={Link} to="/clinical/reminders" size="small">
          Revisar
        </Button>
      }
      sx={{ mb: 2 }}
    >
      <List dense disablePadding>
        {rows.slice(0, 5).map((reminder) => (
          <ListItem key={reminder.remId} disableGutters>
            <ListItemText primary={`${reminder.petName} · ${reminder.ownerName}`} secondary={reminderStatusText(reminder)} />
          </ListItem>
        ))}
      </List>
    </SubCard>
  );
}
