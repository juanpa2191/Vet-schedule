// El texto que se envió (o se intentó enviar) en un recordatorio: la evidencia del aviso (ADR-0018).
import { forwardRef, useImperativeHandle, useState } from 'react';
import { Stack, Typography } from '@mui/material';
import BaseDialog from 'ui-component/extended/BaseDialog';
import LabelValue from 'ui-component/display/LabelValue';
import { fDateTime } from 'utils/formatDate';
import { CHANNEL_LABELS, STATE_LABELS } from '../remindersTerms';

const ReminderMessageDialog = forwardRef(function ReminderMessageDialog(_props, ref) {
  const [reminder, setReminder] = useState(null);

  useImperativeHandle(ref, () => ({ open: (row) => setReminder(row) }));

  return (
    <BaseDialog open={Boolean(reminder)} title="Mensaje del recordatorio" onClose={() => setReminder(null)} onSubmit={(event) => event.preventDefault()} hideSubmit maxWidth="sm">
      {reminder && (
        <Stack spacing={2}>
          <LabelValue label="Estado" value={STATE_LABELS[reminder.state]} />
          <LabelValue label="Canal" value={reminder.channel ? `${CHANNEL_LABELS[reminder.channel]} · ${reminder.destination}` : null} />
          <LabelValue label="Enviado" value={reminder.sentAt ? fDateTime(reminder.sentAt) : null} />
          <Typography variant="body2" sx={{ whiteSpace: 'pre-line' }}>
            {reminder.message}
          </Typography>
        </Stack>
      )}
    </BaseDialog>
  );
});

export default ReminderMessageDialog;
