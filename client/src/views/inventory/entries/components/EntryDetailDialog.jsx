// Detalle de una entrada (ADR-0016): proveedor, factura y sus líneas con lote, vencimiento, cantidad y
// costo. Desde aquí se anula con motivo, si el permiso lo deja: la anulación devuelve las cantidades y el
// servidor la rechaza si algún lote ya no tiene lo que entró.
import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { Alert, Button, Chip, Grid, List, ListItem, ListItemText, Stack } from '@mui/material';
import { getEntryAPI, voidEntryAPI } from 'api/requests/stockMovementsApi';
import useCanDo from 'hooks/useCanDo';
import BaseDialog from 'ui-component/extended/BaseDialog';
import SubCard from 'ui-component/cards/SubCard';
import LabelValue from 'ui-component/display/LabelValue';
import TextInput from 'ui-component/forms/TextInput';
import { fMoneyText } from 'utils/formatNumber';
import { fDateOnly, fDateTime } from 'utils/formatDate';
import { newIdempotencyKey } from 'utils/idempotency';
import { apiErrorMessage, showError, showSuccess } from 'services/ToastService';
import { entryStateLabel, fQuantity, REASON_MAX, reasonRules, unitLabel } from '../../inventoryTerms';

const HALF = { xs: 12, sm: 6 };

const lineText = (line) =>
  [line.lot, line.lotExpiry ? `vence ${fDateOnly(line.lotExpiry)}` : null, line.unitCost ? `costo ${fMoneyText(line.unitCost)}` : null]
    .filter(Boolean)
    .join(' · ');

// open(row, onChanged): `onChanged` recarga el listado después de anular.
const EntryDetailDialog = forwardRef(function EntryDetailDialog(_props, ref) {
  const canDo = useCanDo();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [entry, setEntry] = useState(null);
  const [voiding, setVoiding] = useState(false);
  const onChanged = useRef(null);
  const key = useRef(null);
  const methods = useForm({ defaultValues: { reason: '' } });

  const load = async (senId) => {
    setLoading(true);
    try {
      const { data } = await getEntryAPI(senId);
      setEntry(data);
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo cargar la entrada.'));
      setOpen(false);
    } finally {
      setLoading(false);
    }
  };

  useImperativeHandle(ref, () => ({
    open(row, changed) {
      onChanged.current = changed ?? null;
      setEntry(null);
      setVoiding(false);
      setOpen(true);
      load(row.senId);
    }
  }));

  const startVoid = () => {
    key.current = newIdempotencyKey();
    methods.reset({ reason: '' });
    setVoiding(true);
  };

  const submitVoid = methods.handleSubmit(async ({ reason }) => {
    try {
      const { data } = await voidEntryAPI(entry.senId, reason.trim(), key.current);
      showSuccess(data.message);
      setVoiding(false);
      load(entry.senId);
      onChanged.current?.();
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo anular la entrada.'));
    }
  });

  const canVoid = entry?.state === 'ACTIVE' && canDo('inventory.entries.void');

  return (
    <BaseDialog
      open={open}
      title={entry ? `Entrada del ${fDateOnly(entry.date)}` : 'Entrada'}
      onClose={() => setOpen(false)}
      onSubmit={(event) => event.preventDefault()}
      loading={loading}
      hideSubmit
      maxWidth="md"
      fullScreenOnMobile
    >
      {entry && (
        <Stack spacing={2}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <Chip color={entry.state === 'ACTIVE' ? 'success' : 'default'} label={entryStateLabel(entry.state)} />
          </Stack>
          {entry.state === 'VOIDED' && (
            <Alert severity="info">
              Anulada por {entry.voidedByName ?? '—'} el {fDateTime(entry.voidedAt)}: {entry.voidReason}
            </Alert>
          )}
          <Grid container spacing={2}>
            <Grid size={HALF}>
              <LabelValue label="Proveedor" value={entry.supplier} />
            </Grid>
            <Grid size={HALF}>
              <LabelValue label="NIT" value={entry.supplierTaxId} />
            </Grid>
            <Grid size={HALF}>
              <LabelValue label="Factura" value={entry.invoiceNumber} />
            </Grid>
            <Grid size={HALF}>
              <LabelValue
                label="Registrada por"
                value={entry.createdByName ? `${entry.createdByName} · ${fDateTime(entry.createdAt)}` : null}
              />
            </Grid>
          </Grid>
          {entry.notes && <LabelValue label="Observaciones" value={entry.notes} />}

          <SubCard title={`Productos (${entry.lines.length})`}>
            <List dense disablePadding>
              {entry.lines.map((line) => (
                <ListItem key={line.smvId} disableGutters>
                  <ListItemText
                    primary={`${line.productName} · ${fQuantity(line.quantity)} ${unitLabel(line.unit)}`}
                    secondary={lineText(line) || null}
                  />
                </ListItem>
              ))}
            </List>
          </SubCard>

          {canVoid && !voiding && (
            <Stack direction="row" sx={{ justifyContent: 'flex-end' }}>
              <Button color="error" variant="outlined" onClick={startVoid}>
                Anular entrada
              </Button>
            </Stack>
          )}
          {voiding && (
            <SubCard title="Anular la entrada">
              <FormProvider {...methods}>
                <Stack spacing={1.5}>
                  <TextInput name="reason" label="Motivo de la anulación" type="textarea" maxLength={REASON_MAX} rules={reasonRules()} />
                  <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
                    <Button onClick={() => setVoiding(false)}>Volver</Button>
                    <Button color="error" variant="contained" onClick={submitVoid} disabled={methods.formState.isSubmitting}>
                      Anular
                    </Button>
                  </Stack>
                </Stack>
              </FormProvider>
            </SubCard>
          )}
        </Stack>
      )}
    </BaseDialog>
  );
});

export default EntryDetailDialog;
