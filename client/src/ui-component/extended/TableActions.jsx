// Acciones por fila (DESIGN_SYSTEM): color por `tone`, nunca un hex. Hasta 2 acciones se ven como
// botones; desde 3, menú ⋮ (y siempre en las tarjetas de móvil, con `menu`). Una acción con `confirm`
// pide confirmación antes de ejecutarse. En móvil los botones tienen el tamaño táctil (44 px).
import PropTypes from 'prop-types';
import { useState } from 'react';
import { IconButton, ListItemIcon, ListItemText, Menu, MenuItem, Stack, Tooltip } from '@mui/material';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import useConfirm from 'hooks/useConfirm';

const TONE_COLORS = { edit: 'primary', info: 'info', danger: 'error', neutral: 'default', success: 'success' };

export default function TableActions({ actions, row, menu = false }) {
  const confirm = useConfirm();
  const [anchor, setAnchor] = useState(null);
  const visible = actions.filter((action) => !action.hidden);
  if (visible.length === 0) return null;

  const run = async (action) => {
    setAnchor(null);
    if (action.confirm && !(await confirm(typeof action.confirm === 'function' ? action.confirm(row) : action.confirm))) return;
    action.onClick(row);
  };

  if (visible.length <= 2 && !menu) {
    return (
      <Stack direction="row" spacing={0.5} sx={{ justifyContent: 'flex-end' }}>
        {visible.map((action) => (
          <Tooltip key={action.label} title={action.label}>
            <IconButton size="small" color={TONE_COLORS[action.tone] ?? 'default'} onClick={() => run(action)} aria-label={action.label}>
              {action.icon}
            </IconButton>
          </Tooltip>
        ))}
      </Stack>
    );
  }

  return (
    <>
      <IconButton size={menu ? 'medium' : 'small'} onClick={(e) => setAnchor(e.currentTarget)} aria-label="Acciones">
        <MoreVertIcon fontSize={menu ? 'medium' : 'small'} />
      </IconButton>
      <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)}>
        {visible.map((action) => (
          <MenuItem key={action.label} onClick={() => run(action)} sx={{ color: action.tone === 'danger' ? 'error.main' : undefined }}>
            <ListItemIcon sx={{ color: 'inherit' }}>{action.icon}</ListItemIcon>
            <ListItemText>{action.label}</ListItemText>
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}

TableActions.propTypes = {
  row: PropTypes.object.isRequired,
  menu: PropTypes.bool,
  actions: PropTypes.arrayOf(
    PropTypes.shape({
      label: PropTypes.string.isRequired,
      icon: PropTypes.node,
      tone: PropTypes.oneOf(['edit', 'info', 'danger', 'neutral', 'success']),
      onClick: PropTypes.func.isRequired,
      hidden: PropTypes.bool,
      confirm: PropTypes.oneOfType([PropTypes.object, PropTypes.func])
    })
  ).isRequired
};
