// Alertas del inventario en el inicio (ADR-0016, decisión 10): cuántos productos activos tienen stock
// bajo, lotes por vencer o lotes vencidos. Solo aparece si hay alguna; el detalle está en Productos.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Chip, Stack } from '@mui/material';
import { getInventoryAlertsAPI } from 'api/requests/productsApi';
import SubCard from 'ui-component/cards/SubCard';

const ALERT_CHIPS = [
  { key: 'LOW', color: 'warning', label: (count) => `${count} con stock bajo` },
  { key: 'EXPIRING', color: 'info', label: (count) => `${count} por vencer` },
  { key: 'EXPIRED', color: 'error', label: (count) => `${count} con lotes vencidos` }
];

export default function InventoryAlerts() {
  const [counts, setCounts] = useState(null);

  useEffect(() => {
    getInventoryAlertsAPI()
      .then(({ data }) => setCounts(data))
      .catch(() => setCounts(null));
  }, []);

  const chips = ALERT_CHIPS.filter((chip) => counts?.[chip.key] > 0);
  if (chips.length === 0) return null;

  return (
    <SubCard title="Inventario" sx={{ mb: 2 }}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: { sm: 'center' }, flexWrap: 'wrap' }} useFlexGap>
        {chips.map((chip) => (
          <Chip key={chip.key} color={chip.color} variant="outlined" label={chip.label(counts[chip.key])} />
        ))}
        <Button component={Link} to="/inventory/products" size="small">
          Ver productos
        </Button>
      </Stack>
    </SubCard>
  );
}
