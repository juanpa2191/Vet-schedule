// Detalle de una venta (ADR-0017): líneas, totales, pagos, estado de la factura electrónica y notas
// crédito. Desde aquí se cobra, se edita o descarta el borrador, se descarga el recibo, se hace una nota
// crédito y se reenvía a la DIAN lo que no fue aceptado.
import PropTypes from 'prop-types';
import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { Alert, Button, Chip, Grid, List, ListItem, ListItemText, Stack, Typography } from '@mui/material';
import { discardSaleAPI, getReceiptPdfAPI, getSaleAPI, resendDocumentAPI } from 'api/requests/salesApi';
import useCanDo from 'hooks/useCanDo';
import BaseDialog from 'ui-component/extended/BaseDialog';
import SubCard from 'ui-component/cards/SubCard';
import LabelValue from 'ui-component/display/LabelValue';
import TextInput from 'ui-component/forms/TextInput';
import { fDateTime } from 'utils/formatDate';
import { fMoneyText } from 'utils/formatNumber';
import { apiErrorMessage, showError, showSuccess } from 'services/ToastService';
import { DOCUMENT_STATUS, downloadPdf, REASON_MAX, reasonRules, saleStateColor, saleStateLabel } from '../../billingTerms';

const THIRD = { xs: 12, sm: 4 };

function DocumentStatus({ document, canResend, onResend }) {
  if (!document) return null;
  const status = DOCUMENT_STATUS[document.status] ?? { label: document.status, color: 'default' };
  return (
    <Alert
      severity={{ success: 'success', error: 'error', warning: 'warning' }[status.color] ?? 'info'}
      action={
        canResend && document.status !== 'ACCEPTED' ? (
          <Button color="inherit" size="small" onClick={() => onResend(document)}>
            Reenviar
          </Button>
        ) : null
      }
    >
      {document.number}: {status.label}
      {document.cufe ? ` · CUFE ${document.cufe.slice(0, 24)}…` : ''}
      {document.messages.length ? ` · ${document.messages.join(' ')}` : ''}
    </Alert>
  );
}
DocumentStatus.propTypes = { document: PropTypes.object, canResend: PropTypes.bool, onResend: PropTypes.func.isRequired };

// open(row) · reload(). Los botones llaman a los diálogos del padre: onCharge, onEdit, onCreditNote.
const SaleDetailDialog = forwardRef(function SaleDetailDialog({ onCharge, onEdit, onCreditNote, onChanged }, ref) {
  const canDo = useCanDo();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [sale, setSale] = useState(null);
  const [discarding, setDiscarding] = useState(false);
  const current = useRef(null);
  const methods = useForm({ defaultValues: { reason: '' } });

  const load = async (salId) => {
    setLoading(true);
    try {
      const { data } = await getSaleAPI(salId);
      setSale(data);
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo cargar la venta.'));
      setOpen(false);
    } finally {
      setLoading(false);
    }
  };

  useImperativeHandle(ref, () => ({
    open(row) {
      current.current = row.salId;
      setSale(null);
      setDiscarding(false);
      setOpen(true);
      load(row.salId);
    },
    reload() {
      if (current.current) load(current.current);
    }
  }));

  const resend = async (document) => {
    try {
      const { data } = await resendDocumentAPI(document.edcId);
      showSuccess(data.message);
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo reenviar.'));
    }
    load(sale.salId);
  };

  const submitDiscard = methods.handleSubmit(async ({ reason }) => {
    try {
      const { data } = await discardSaleAPI(sale.salId, reason.trim());
      showSuccess(data.message);
      setDiscarding(false);
      load(sale.salId);
      onChanged();
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo descartar la venta.'));
    }
  });

  const isOpen = sale?.state === 'OPEN';
  const isPaid = sale?.state === 'PAID';

  return (
    <BaseDialog
      open={open}
      title={sale ? (sale.number ?? 'Venta abierta') : 'Venta'}
      onClose={() => setOpen(false)}
      onSubmit={(event) => event.preventDefault()}
      loading={loading}
      hideSubmit
      maxWidth="md"
      fullScreenOnMobile
    >
      {sale && (
        <Stack spacing={2}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
            <Chip color={saleStateColor(sale.state)} label={saleStateLabel(sale.state)} />
            {sale.docType && <Chip variant="outlined" label={sale.docType === 'INVOICE' ? 'Factura electrónica' : 'Recibo de caja'} />}
          </Stack>
          <DocumentStatus document={sale.document} canResend={canDo('billing.documents.resend')} onResend={resend} />
          {sale.state === 'DISCARDED' && (
            <Alert severity="info">
              Descartada por {sale.discardedByName ?? '—'} el {fDateTime(sale.discardedAt)}: {sale.discardReason}
            </Alert>
          )}
          <Grid container spacing={2}>
            <Grid size={THIRD}>
              <LabelValue label="Comprador" value={sale.buyerName} />
            </Grid>
            <Grid size={THIRD}>
              <LabelValue label="Mascota" value={sale.petName} />
            </Grid>
            <Grid size={THIRD}>
              <LabelValue label={isPaid ? 'Cobrada' : 'Creada'} value={[fDateTime(isPaid ? sale.paidAt : sale.createdAt), isPaid ? sale.paidByName : sale.createdByName].filter(Boolean).join(' · ')} />
            </Grid>
          </Grid>
          <SubCard title={`Líneas (${sale.lines.length})`}>
            <List dense disablePadding>
              {sale.lines.map((line) => (
                <ListItem key={line.slnId} disableGutters secondaryAction={<Typography variant="body2">{fMoneyText(line.total)}</Typography>}>
                  <ListItemText
                    primary={`${line.quantity.replace(/\.00$/, '')} × ${line.description}`}
                    secondary={[
                      fMoneyText(line.unitPrice),
                      line.discount !== '0.00' ? `descuento ${fMoneyText(line.discount)}` : null,
                      line.vatAmount !== '0.00' ? `IVA ${fMoneyText(line.vatAmount)}` : null,
                      line.lotNumber ? `lote ${line.lotNumber}` : null,
                      line.creditedAmount !== '0.00' ? `acreditado ${fMoneyText(line.creditedAmount)}` : null
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  />
                </ListItem>
              ))}
            </List>
            <Stack spacing={0.5} sx={{ alignItems: 'flex-end', mt: 1 }}>
              {sale.vatTotal && sale.vatTotal !== '0.00' && (
                <Typography variant="body2" color="text.secondary">
                  Base {fMoneyText(sale.subtotal)} · IVA {fMoneyText(sale.vatTotal)}
                </Typography>
              )}
              <Typography variant="h5">Total: {fMoneyText(sale.total)}</Typography>
            </Stack>
          </SubCard>
          {isPaid && (
            <SubCard title="Pagos">
              <List dense disablePadding>
                {sale.payments.map((payment, index) => (
                  <ListItem key={index} disableGutters secondaryAction={<Typography variant="body2">{fMoneyText(payment.amount)}</Typography>}>
                    <ListItemText primary={payment.methodLabel} secondary={payment.reference} />
                  </ListItem>
                ))}
                {sale.change !== '0.00' && (
                  <ListItem disableGutters secondaryAction={<Typography variant="body2">{fMoneyText(sale.change)}</Typography>}>
                    <ListItemText primary="Cambio" />
                  </ListItem>
                )}
              </List>
            </SubCard>
          )}
          {sale.creditNotes.length > 0 && (
            <SubCard title="Notas crédito">
              <List dense disablePadding>
                {sale.creditNotes.map((note) => (
                  <ListItem key={note.cntId} disableGutters secondaryAction={<Typography variant="body2">−{fMoneyText(note.total)}</Typography>}>
                    <ListItemText
                      primary={`${note.number} · ${note.reason}`}
                      secondary={[fDateTime(note.createdAt), note.document ? DOCUMENT_STATUS[note.document.status]?.label : null].filter(Boolean).join(' · ')}
                    />
                  </ListItem>
                ))}
              </List>
            </SubCard>
          )}
          {sale.notes && <LabelValue label="Observaciones" value={sale.notes} />}

          {!discarding && (
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ justifyContent: 'flex-end' }}>
              {isOpen && canDo('billing.sales.create') && (
                <>
                  <Button color="error" variant="outlined" onClick={() => setDiscarding(true)}>
                    Descartar
                  </Button>
                  <Button variant="outlined" onClick={() => onEdit(sale)}>
                    Editar
                  </Button>
                </>
              )}
              {isOpen && canDo('billing.sales.confirm') && (
                <Button variant="contained" color="success" onClick={() => onCharge(sale)}>
                  Cobrar
                </Button>
              )}
              {isPaid && (
                <Button variant="outlined" onClick={() => downloadPdf(() => getReceiptPdfAPI(sale.salId), `${sale.number.toLowerCase()}.pdf`)}>
                  Descargar recibo
                </Button>
              )}
              {isPaid && canDo('billing.creditNotes.create') && (
                <Button variant="outlined" color="warning" onClick={() => onCreditNote(sale)}>
                  Nota crédito
                </Button>
              )}
            </Stack>
          )}
          {discarding && (
            <FormProvider {...methods}>
              <Stack spacing={1}>
                <TextInput name="reason" label="Motivo para descartar" maxLength={REASON_MAX} rules={reasonRules()} />
                <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
                  <Button onClick={() => setDiscarding(false)}>Cancelar</Button>
                  <Button color="error" variant="contained" onClick={submitDiscard} disabled={methods.formState.isSubmitting}>
                    Descartar venta
                  </Button>
                </Stack>
              </Stack>
            </FormProvider>
          )}
        </Stack>
      )}
    </BaseDialog>
  );
});

SaleDetailDialog.propTypes = {
  onCharge: PropTypes.func.isRequired,
  onEdit: PropTypes.func.isRequired,
  onCreditNote: PropTypes.func.isRequired,
  onChanged: PropTypes.func.isRequired
};

export default SaleDetailDialog;
