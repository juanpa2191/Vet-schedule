// Ficha del producto (ADR-0016): datos, stock y alertas, lotes con existencias (el que vence primero
// arriba) y los últimos movimientos. Desde aquí se registran salidas (uso, consumo, entrega) y ajustes
// o bajas, según el permiso.
import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { Button, Chip, Grid, List, ListItem, ListItemText, Stack, Typography } from '@mui/material';
import { getProductAPI } from 'api/requests/productsApi';
import { paginationMovementsAPI } from 'api/requests/stockMovementsApi';
import useCanDo from 'hooks/useCanDo';
import BaseDialog from 'ui-component/extended/BaseDialog';
import SubCard from 'ui-component/cards/SubCard';
import LabelValue from 'ui-component/display/LabelValue';
import { fMoneyText } from 'utils/formatNumber';
import { fDateOnly, fDateTime } from 'utils/formatDate';
import { apiErrorMessage, showError } from 'services/ToastService';
import StockMovementDialog from './StockMovementDialog';
import { fQuantity, isPositiveQuantity, lotName, MOVEMENT_TYPE_LABELS, productTypeLabel, unitLabel } from '../../inventoryTerms';

const HALF = { xs: 12, sm: 6 };

const movementText = (movement, unit) =>
  [
    MOVEMENT_TYPE_LABELS[movement.type] ?? movement.type,
    `${fQuantity(movement.quantity)} ${unit}`,
    movement.lot && movement.lot !== 'sin lote' ? `lote ${movement.lot}` : null
  ]
    .filter(Boolean)
    .join(' · ');

const ProductDetailDialog = forwardRef(function ProductDetailDialog(_props, ref) {
  const canDo = useCanDo();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [product, setProduct] = useState(null);
  const [movements, setMovements] = useState([]);
  const onChanged = useRef(null);
  const movementDialog = useRef(null);

  const load = async (prdId) => {
    setLoading(true);
    try {
      const [{ data }, history] = await Promise.all([
        getProductAPI(prdId),
        canDo('inventory.movements.view') ? paginationMovementsAPI({ prdId, rows: 20 }) : Promise.resolve({ data: { results: [] } })
      ]);
      setProduct(data);
      setMovements(history.data.results);
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo cargar el producto.'));
      setOpen(false);
    } finally {
      setLoading(false);
    }
  };

  useImperativeHandle(ref, () => ({
    open(row, reload) {
      onChanged.current = reload;
      setProduct(null);
      setMovements([]);
      setOpen(true);
      load(row.prdId);
    }
  }));

  const afterMovement = () => {
    load(product.prdId);
    onChanged.current?.();
  };

  const unit = product ? unitLabel(product.unit) : '';
  const hasStock = product?.lots.some((lot) => isPositiveQuantity(lot.stock)) ?? false;

  return (
    <BaseDialog
      open={open}
      title={product ? product.name : 'Producto'}
      onClose={() => setOpen(false)}
      loading={loading}
      hideSubmit
      maxWidth="md"
      fullScreenOnMobile
    >
      {product && (
        <Stack spacing={2}>
          <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', gap: 1 }}>
            {canDo('inventory.exits.create') && (
              <Button variant="contained" disabled={!hasStock} onClick={() => movementDialog.current.open({ mode: 'exit', product })}>
                Registrar salida
              </Button>
            )}
            {canDo('inventory.adjustments.create') && (
              <Button variant="outlined" onClick={() => movementDialog.current.open({ mode: 'adjustment', product })}>
                Ajuste o baja
              </Button>
            )}
          </Stack>
          <SubCard title="Datos">
            <Grid container spacing={2}>
              <Grid size={HALF}>
                <LabelValue label="Tipo" value={productTypeLabel(product.type)} />
              </Grid>
              <Grid size={HALF}>
                <LabelValue label="Presentación" value={product.presentation} />
              </Grid>
              <Grid size={HALF}>
                <LabelValue label="Laboratorio o marca" value={product.brand} />
              </Grid>
              <Grid size={HALF}>
                <LabelValue label="Código" value={product.code} />
              </Grid>
              <Grid size={HALF}>
                <LabelValue label="Stock disponible (sin vencer)" value={`${fQuantity(product.usableStock)} ${unit}`} />
              </Grid>
              <Grid size={HALF}>
                <LabelValue label="Stock mínimo" value={product.minStock ? `${fQuantity(product.minStock)} ${unit}` : null} />
              </Grid>
              <Grid size={HALF}>
                <LabelValue label="Precio de venta" value={product.salePrice ? fMoneyText(product.salePrice) : null} />
              </Grid>
              <Grid size={HALF}>
                <LabelValue label="Vacuna del catálogo" value={product.vaccineName} />
              </Grid>
            </Grid>
            <Stack direction="row" spacing={1} sx={{ mt: 2, flexWrap: 'wrap', gap: 1 }}>
              {product.low && <Chip color="warning" variant="outlined" label="Stock bajo" />}
              {product.expiring && <Chip color="info" variant="outlined" label={`${product.expiringLots} lote(s) por vencer`} />}
              {product.expired && (
                <Chip color="error" variant="outlined" label={`${product.expiredLots} lote(s) vencido(s): dales de baja`} />
              )}
            </Stack>
          </SubCard>
          <SubCard title={product.tracksLots ? 'Lotes con existencias' : 'Existencias'}>
            {product.lots.length === 0 ? (
              <Typography color="text.secondary">No hay existencias. Registra una entrada de compra.</Typography>
            ) : (
              <List dense disablePadding>
                {product.lots.map((lot) => (
                  <ListItem
                    key={lot.pltId}
                    disableGutters
                    secondaryAction={lot.expired && <Chip size="small" color="error" label="Vencido" />}
                  >
                    <ListItemText
                      primary={`${lotName(lot)} · ${fQuantity(lot.stock)} ${unit}`}
                      secondary={lot.expiryDate ? `Vence el ${fDateOnly(lot.expiryDate)}` : null}
                    />
                  </ListItem>
                ))}
              </List>
            )}
          </SubCard>
          {canDo('inventory.movements.view') && (
            <SubCard title="Últimos movimientos">
              {movements.length === 0 ? (
                <Typography color="text.secondary">Todavía no hay movimientos.</Typography>
              ) : (
                <List dense disablePadding>
                  {movements.map((movement) => (
                    <ListItem key={movement.smvId} disableGutters>
                      <ListItemText
                        primary={movementText(movement, unit)}
                        secondary={[
                          fDateTime(movement.createdAt),
                          movement.createdByName,
                          movement.petName,
                          movement.supplier,
                          movement.reason
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      />
                    </ListItem>
                  ))}
                </List>
              )}
            </SubCard>
          )}
          <StockMovementDialog ref={movementDialog} onSaved={afterMovement} />
        </Stack>
      )}
    </BaseDialog>
  );
});

export default ProductDetailDialog;
