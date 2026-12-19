// Historia clínica de una mascota como línea de tiempo (ADR-0009), lo más reciente primero. Un clic
// abre el detalle con su historial y la anulación. Pide ver la historia (clinical.clinicalRecords.view).
import PropTypes from 'prop-types';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button, Chip, List, ListItemButton, ListItemText, Stack, Typography } from '@mui/material';
import { paginationClinicalRecordsAPI } from 'api/requests/clinicalRecordsApi';
import { fDateTime } from 'utils/formatDate';
import { apiErrorMessage, showError } from 'services/ToastService';
import ClinicalRecordDialog from './ClinicalRecordDialog';
import { STATE_COLORS, STATE_LABELS, TYPE_LABELS } from '../clinicalRecordTerms';

const PAGE = 20;

// `onChanged`: algo cambió dentro del detalle (cierre, corrección, anulación); la ficha recarga lo suyo.
export default function ClinicalHistory({ petId, reloadKey = 0, onChanged }) {
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const detail = useRef(null);

  const load = useCallback(
    async (count = PAGE) => {
      setLoading(true);
      try {
        const { data } = await paginationClinicalRecordsAPI({ petId, first: 0, rows: count });
        setRows(data.results);
        setTotal(data.total);
      } catch (err) {
        showError(apiErrorMessage(err, 'No se pudo cargar la historia clínica.'));
      } finally {
        setLoading(false);
      }
    },
    [petId]
  );

  useEffect(() => {
    load();
  }, [load, reloadKey]);

  if (!loading && rows.length === 0) {
    return (
      <Typography variant="body2" color="text.secondary">
        Todavía no tiene registros clínicos.
      </Typography>
    );
  }

  return (
    <>
      <List dense disablePadding>
        {rows.map((row) => (
          <ListItemButton
            key={row.clrId}
            onClick={() => detail.current.open(row, () => (onChanged ? onChanged() : load(rows.length)))}
            sx={{ borderRadius: 1 }}
          >
            <ListItemText
              primary={
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                  <span>{TYPE_LABELS[row.type] ?? row.type}</span>
                  <Chip size="small" color={STATE_COLORS[row.state]} variant="outlined" label={STATE_LABELS[row.state]} />
                </Stack>
              }
              secondary={[row.summary, `${fDateTime(row.attendedAt)} · ${row.vetName ?? '—'}`].filter(Boolean).join(' · ')}
            />
          </ListItemButton>
        ))}
      </List>
      {rows.length < total && (
        <Button size="small" onClick={() => load(rows.length + PAGE)} disabled={loading}>
          Ver más
        </Button>
      )}
      <ClinicalRecordDialog ref={detail} />
    </>
  );
}

ClinicalHistory.propTypes = { petId: PropTypes.string.isRequired, reloadKey: PropTypes.number, onChanged: PropTypes.func };
