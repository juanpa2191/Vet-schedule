// Detalle de un turno de caja (ADR-0017, decisión 7): resumen, PDF del cierre y, para quien administra la
// caja, cerrar el turno abierto de otra persona con motivo.
import PropTypes from 'prop-types';
import { forwardRef, useImperativeHandle, useState } from 'react';
import { Button, Chip, Stack } from '@mui/material';
import { getCashSessionAPI, getCashSessionPdfAPI } from 'api/requests/cashSessionsApi';
import BaseDialog from 'ui-component/extended/BaseDialog';
import { fDateTime } from 'utils/formatDate';
import { apiErrorMessage, showError } from 'services/ToastService';
import { downloadPdf } from '../../billingTerms';
import CashSessionSummary from './CashSessionSummary';

const downloadSessionPdf = (session) => downloadPdf(() => getCashSessionPdfAPI(session.cshId), `turno-caja-${String(session.openedAt).slice(0, 10)}.pdf`);


const CashSessionDetailDialog = forwardRef(function CashSessionDetailDialog({ onCloseSession }, ref) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [session, setSession] = useState(null);
  const [canManage, setCanManage] = useState(false);

  useImperativeHandle(ref, () => ({
    async open(row, { manage = false } = {}) {
      setSession(null);
      setCanManage(manage);
      setOpen(true);
      setLoading(true);
      try {
        const { data } = await getCashSessionAPI(row.cshId);
        setSession(data);
      } catch (err) {
        showError(apiErrorMessage(err, 'No se pudo cargar el turno.'));
        setOpen(false);
      } finally {
        setLoading(false);
      }
    }
  }));

  return (
    <BaseDialog
      open={open}
      title={session ? `Turno de ${session.cashierName ?? '—'}` : 'Turno de caja'}
      onClose={() => setOpen(false)}
      onSubmit={(event) => event.preventDefault()}
      loading={loading}
      hideSubmit
      maxWidth="md"
      fullScreenOnMobile
    >
      {session && (
        <Stack spacing={2}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
            <Chip color={session.state === 'OPEN' ? 'warning' : 'default'} label={session.state === 'OPEN' ? 'Abierto' : 'Cerrado'} />
            <Chip variant="outlined" label={`Abierto el ${fDateTime(session.openedAt)}`} />
          </Stack>
          <CashSessionSummary session={session} />
          <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
            <Button variant="outlined" onClick={() => downloadSessionPdf(session)}>
              Descargar PDF
            </Button>
            {canManage && session.state === 'OPEN' && (
              <Button
                color="warning"
                variant="contained"
                onClick={() => {
                  setOpen(false);
                  onCloseSession(session);
                }}
              >
                Cerrar este turno
              </Button>
            )}
          </Stack>
        </Stack>
      )}
    </BaseDialog>
  );
});

CashSessionDetailDialog.propTypes = { onCloseSession: PropTypes.func.isRequired };

export default CashSessionDetailDialog;
