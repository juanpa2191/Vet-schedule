// Resumen de un turno de caja (ADR-0017, decisión 7): base, efectivo esperado, ventas, totales por medio y
// movimientos. Lo usan "Mi turno" y el detalle de un turno.
import PropTypes from 'prop-types';
import { Grid, List, ListItem, ListItemText, Typography } from '@mui/material';
import SubCard from 'ui-component/cards/SubCard';
import LabelValue from 'ui-component/display/LabelValue';
import { fDateTime } from 'utils/formatDate';
import { fMoneyText } from 'utils/formatNumber';

const THIRD = { xs: 12, sm: 4 };

export default function CashSessionSummary({ session }) {
  const closed = session.state === 'CLOSED';
  return (
    <Grid container spacing={2}>
      <Grid size={THIRD}>
        <LabelValue label="Base" value={fMoneyText(session.openingAmount)} />
      </Grid>
      <Grid size={THIRD}>
        <LabelValue label="Efectivo esperado" value={fMoneyText(closed ? session.expectedAmount : session.expectedCash)} />
      </Grid>
      <Grid size={THIRD}>
        <LabelValue label="Ventas" value={`${session.salesCount ?? 0} · ${fMoneyText(session.salesTotal ?? '0')}`} />
      </Grid>
      {closed && (
        <>
          <Grid size={THIRD}>
            <LabelValue label="Efectivo contado" value={fMoneyText(session.countedAmount)} />
          </Grid>
          <Grid size={THIRD}>
            <LabelValue label="Diferencia" value={fMoneyText(session.difference)} />
          </Grid>
          <Grid size={THIRD}>
            <LabelValue label="Cerrado" value={[fDateTime(session.closedAt), session.closedByName].filter(Boolean).join(' · ')} />
          </Grid>
          {session.closeReason && (
            <Grid size={{ xs: 12 }}>
              <LabelValue label="Motivo del cierre" value={session.closeReason} />
            </Grid>
          )}
        </>
      )}
      <Grid size={{ xs: 12, md: 6 }}>
        <SubCard title="Por medio de pago">
          <List dense disablePadding>
            {(session.byMethod ?? []).map((item) => (
              <ListItem key={item.method} disableGutters secondaryAction={<Typography variant="body2">{fMoneyText(item.amount)}</Typography>}>
                <ListItemText primary={item.label} />
              </ListItem>
            ))}
            <ListItem disableGutters secondaryAction={<Typography variant="body2">−{fMoneyText(session.changeTotal ?? '0')}</Typography>}>
              <ListItemText primary="Cambio entregado" />
            </ListItem>
            <ListItem disableGutters secondaryAction={<Typography variant="body2">−{fMoneyText(session.refundsTotal ?? '0')}</Typography>}>
              <ListItemText primary="Devoluciones en efectivo" />
            </ListItem>
          </List>
        </SubCard>
      </Grid>
      <Grid size={{ xs: 12, md: 6 }}>
        <SubCard title={`Ingresos y egresos (${session.movements?.length ?? 0})`}>
          {session.movements?.length ? (
            <List dense disablePadding>
              {session.movements.map((movement) => (
                <ListItem
                  key={movement.cmvId}
                  disableGutters
                  secondaryAction={
                    <Typography variant="body2" color={movement.type === 'IN' ? 'success.main' : 'error.main'}>
                      {movement.type === 'IN' ? '+' : '−'}
                      {fMoneyText(movement.amount)}
                    </Typography>
                  }
                >
                  <ListItemText primary={movement.reason} secondary={`${fDateTime(movement.createdAt)} · ${movement.createdByName ?? ''}`} />
                </ListItem>
              ))}
            </List>
          ) : (
            <Typography variant="body2" color="text.secondary">
              Sin ingresos ni egresos.
            </Typography>
          )}
        </SubCard>
      </Grid>
    </Grid>
  );
}

CashSessionSummary.propTypes = { session: PropTypes.object.isRequired };
