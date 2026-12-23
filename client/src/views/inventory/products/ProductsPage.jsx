// Productos del inventario (ADR-0016): listado sobre MasterPage (DEC-021) con el stock y las alertas
// que calcula el servidor (stock bajo, por vencer, vencidos), su diálogo propio y la ficha con lotes,
// movimientos, salidas, ajustes y bajas. Un producto no se elimina: se inactiva.
import { useCallback, useMemo, useRef } from 'react';
import { Chip, Stack, Typography } from '@mui/material';
import Inventory2Icon from '@mui/icons-material/Inventory2';
import VisibilityIcon from '@mui/icons-material/Visibility';
import { productsListApi } from 'api/requests/productsApi';
import MasterPage from 'ui-component/extended/MasterPage';
import { fDateOnly } from 'utils/formatDate';
import ProductDialog from './components/ProductDialog';
import ProductDetailDialog from './components/ProductDetailDialog';
import { ALERT_OPTIONS, fQuantity, PRODUCT_TYPE_OPTIONS, productTypeLabel, unitLabel } from '../inventoryTerms';

const AlertChips = ({ row }) => (
  <Stack direction="row" spacing={0.5} sx={{ flexWrap: 'wrap' }}>
    {row.low && <Chip size="small" color="warning" variant="outlined" label="Stock bajo" />}
    {row.expiring && <Chip size="small" color="info" variant="outlined" label="Por vencer" />}
    {row.expired && <Chip size="small" color="error" variant="outlined" label="Vencido" />}
  </Stack>
);

const COLUMNS = [
  {
    field: 'name',
    headerName: 'Producto',
    sortable: true,
    render: (row) => (
      <div>
        <Typography variant="body2">{row.name}</Typography>
        {row.presentation && (
          <Typography variant="caption" color="text.secondary">
            {row.presentation}
          </Typography>
        )}
      </div>
    )
  },
  { field: 'type', headerName: 'Tipo', sortable: true, render: (row) => productTypeLabel(row.type) },
  { field: 'stock', headerName: 'Stock', align: 'right', render: (row) => `${fQuantity(row.usableStock)} ${unitLabel(row.unit)}` },
  { field: 'nearestExpiry', headerName: 'Próximo vencimiento', render: (row) => fDateOnly(row.nearestExpiry) || '—' },
  { field: 'alerts', headerName: 'Alertas', render: (row) => <AlertChips row={row} /> }
];

export default function ProductsPage() {
  const detail = useRef(null);
  const filterFields = useMemo(
    () => [
      { key: 'search', label: 'Nombre, código, marca o presentación', type: 'text' },
      { key: 'type', label: 'Tipo', type: 'select', options: PRODUCT_TYPE_OPTIONS },
      { key: 'alert', label: 'Alerta', type: 'select', options: ALERT_OPTIONS }
    ],
    []
  );
  const extraActions = useCallback(
    (row, reload) => [
      {
        label: 'Ver ficha',
        icon: <VisibilityIcon fontSize="small" />,
        tone: 'info',
        onClick: () => detail.current.open(row, reload)
      }
    ],
    []
  );

  return (
    <>
      <MasterPage
        title="Productos"
        description="Medicamentos, vacunas, insumos médicos y productos de venta, con su stock y sus lotes."
        icon={Inventory2Icon}
        idField="prdId"
        api={productsListApi}
        permissions="inventory.products"
        columns={COLUMNS}
        filterFields={filterFields}
        dialog={ProductDialog}
        extraActions={extraActions}
        label="producto"
        labelPlural="productos"
      />
      <ProductDetailDialog ref={detail} />
    </>
  );
}
