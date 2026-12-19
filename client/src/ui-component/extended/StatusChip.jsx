// Estado de un registro: siempre con texto, nunca solo color (DESIGN_SYSTEM).
import PropTypes from 'prop-types';
import { Chip } from '@mui/material';
import { STATUS, STATUS_LABELS } from 'utils/constants';

const COLORS = { [STATUS.ACTIVE]: 'success', [STATUS.INACTIVE]: 'warning', [STATUS.DELETED]: 'error' };

export default function StatusChip({ staId, label }) {
  return <Chip size="small" variant="outlined" color={COLORS[staId] ?? 'default'} label={label ?? STATUS_LABELS[staId] ?? '—'} />;
}

StatusChip.propTypes = { staId: PropTypes.number, label: PropTypes.string };
