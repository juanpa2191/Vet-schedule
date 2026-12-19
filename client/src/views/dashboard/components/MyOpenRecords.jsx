// "Mis registros abiertos" (ADR-0009, decisión 7): sin cierre automático en la v1, el inicio le
// muestra al veterinario lo que tiene en elaboración. Solo aparece si hay alguno.
import { useCallback, useEffect, useRef, useState } from 'react';
import { List, ListItemButton, ListItemText } from '@mui/material';
import { getMyOpenClinicalRecordsAPI } from 'api/requests/clinicalRecordsApi';
import SubCard from 'ui-component/cards/SubCard';
import ClinicalRecordDialog from 'views/clinical/clinicalRecords/components/ClinicalRecordDialog';
import { TYPE_LABELS } from 'views/clinical/clinicalRecords/clinicalRecordTerms';
import { fDateTime } from 'utils/formatDate';

export default function MyOpenRecords() {
  const [rows, setRows] = useState([]);
  const detail = useRef(null);

  const load = useCallback(() => {
    getMyOpenClinicalRecordsAPI()
      .then(({ data }) => setRows(data))
      .catch(() => setRows([]));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (rows.length === 0) return null;

  return (
    <SubCard title={`Tus registros abiertos (${rows.length})`} sx={{ mb: 2 }}>
      <List dense disablePadding>
        {rows.map((row) => (
          <ListItemButton key={row.clrId} onClick={() => detail.current.open(row, load)} sx={{ borderRadius: 1 }}>
            <ListItemText
              primary={`${row.petName} · historia ${row.petRecordNumber}`}
              secondary={`${TYPE_LABELS[row.type] ?? row.type} · ${fDateTime(row.attendedAt)}`}
            />
          </ListItemButton>
        ))}
      </List>
      <ClinicalRecordDialog ref={detail} />
    </SubCard>
  );
}
