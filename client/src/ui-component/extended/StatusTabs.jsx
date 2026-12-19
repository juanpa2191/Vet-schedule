// Pestañas por estado con conteo (DEC-022). Cuentan dentro de los filtros activos.
import PropTypes from 'prop-types';
import { Chip, Stack, Tab, Tabs } from '@mui/material';
import { STATUS } from 'utils/constants';

const TABS = [
  { value: null, label: 'Todos' },
  { value: STATUS.ACTIVE, label: 'Activos' },
  { value: STATUS.INACTIVE, label: 'Inactivos' }
];

export default function StatusTabs({ value, onChange, counts = {} }) {
  const total = Object.values(counts).reduce((sum, n) => sum + n, 0);
  const countOf = (staId) => (staId === null ? total : (counts[staId] ?? 0));
  return (
    <Tabs value={value ?? 'all'} onChange={(_e, next) => onChange(next === 'all' ? null : next)} aria-label="Filtrar por estado">
      {TABS.map((tab) => (
        <Tab
          key={tab.label}
          value={tab.value ?? 'all'}
          label={
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              <span>{tab.label}</span>
              <Chip size="small" label={countOf(tab.value)} />
            </Stack>
          }
        />
      ))}
    </Tabs>
  );
}

StatusTabs.propTypes = { value: PropTypes.number, onChange: PropTypes.func.isRequired, counts: PropTypes.object };
