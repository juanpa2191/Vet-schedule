// Pestañas por estado con conteo (DEC-022). Cuentan dentro de los filtros activos.
// `labels` cambia los nombres cuando el registro los pide en femenino u otro término
// (p. ej. clínicas: { active: 'Activas', inactive: 'Suspendidas', all: 'Todas' }).
import PropTypes from 'prop-types';
import { Chip, Stack, Tab, Tabs } from '@mui/material';
import { STATUS } from 'utils/constants';

const DEFAULT_LABELS = { all: 'Todos', active: 'Activos', inactive: 'Inactivos' };

export default function StatusTabs({ value, onChange, counts = {}, labels }) {
  const names = { ...DEFAULT_LABELS, ...labels };
  const tabs = [
    { value: null, label: names.all },
    { value: STATUS.ACTIVE, label: names.active },
    { value: STATUS.INACTIVE, label: names.inactive }
  ];
  const total = Object.values(counts).reduce((sum, n) => sum + n, 0);
  const countOf = (staId) => (staId === null ? total : (counts[staId] ?? 0));
  return (
    <Tabs value={value ?? 'all'} onChange={(_e, next) => onChange(next === 'all' ? null : next)} aria-label="Filtrar por estado">
      {tabs.map((tab) => (
        <Tab
          key={tab.value ?? 'all'}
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

StatusTabs.propTypes = {
  value: PropTypes.number,
  onChange: PropTypes.func.isRequired,
  counts: PropTypes.object,
  labels: PropTypes.shape({ all: PropTypes.string, active: PropTypes.string, inactive: PropTypes.string })
};
