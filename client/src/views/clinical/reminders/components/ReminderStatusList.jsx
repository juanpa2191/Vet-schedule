// Estado de los recordatorios de una cita o de una mascota (ADR-0018, decisión 11): enviado, pendiente,
// fallido o por qué no salió. Solo se ve con clinical.reminders.view.
import PropTypes from 'prop-types';
import { useEffect, useState } from 'react';
import { List, ListItem, ListItemText, Typography } from '@mui/material';
import NotificationsActiveOutlinedIcon from '@mui/icons-material/NotificationsActiveOutlined';
import { listSourceRemindersAPI } from 'api/requests/remindersApi';
import { reminderStatusText } from '../remindersTerms';

export default function ReminderStatusList({ aptId = null, petId = null, limit = 5, reloadKey = 0, title = null }) {
  const [rows, setRows] = useState([]);

  useEffect(() => {
    let active = true;
    listSourceRemindersAPI(aptId ? { aptId } : { petId })
      .then(({ data }) => active && setRows(data))
      .catch(() => active && setRows([]));
    return () => {
      active = false;
    };
  }, [aptId, petId, reloadKey]);

  if (rows.length === 0) return null;
  return (
    <div data-testid="reminder-status">
      {title && <Typography variant="subtitle2">{title}</Typography>}
      <List dense disablePadding>
        {rows.slice(0, limit).map((reminder) => (
          <ListItem key={reminder.remId} disableGutters sx={{ gap: 1, alignItems: 'flex-start' }}>
            <NotificationsActiveOutlinedIcon fontSize="small" color={reminder.state === 'FAILED' ? 'error' : 'action'} sx={{ mt: 0.5 }} />
            <ListItemText primary={reminderStatusText(reminder)} slotProps={{ primary: { variant: 'body2' } }} />
          </ListItem>
        ))}
      </List>
    </div>
  );
}

ReminderStatusList.propTypes = {
  aptId: PropTypes.string,
  petId: PropTypes.string,
  limit: PropTypes.number,
  reloadKey: PropTypes.number,
  title: PropTypes.node
};
