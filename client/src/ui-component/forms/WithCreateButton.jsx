// Un desplegable con su botón "+" a la derecha, para crear lo que falta sin salir del formulario
// (DEC-052). Siempre a la vista: una opción "Crear…" al final de una lista larga no se encuentra.
import PropTypes from 'prop-types';
import { Box, IconButton, Tooltip } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';

// Del alto de un campo, para que queden en línea; el área táctil llega a 44 px con el ::after.
const BUTTON_SX = {
  width: 44,
  height: 38,
  border: 1,
  borderColor: 'divider',
  borderRadius: 2,
  '&::after': { content: '""', position: 'absolute', inset: '-4px 0' }
};

// Sin quitar el foco del campo: lo que se lleva escrito en el buscador pasa al formulario nuevo.
const keepFocus = (event) => event.preventDefault();

export default function WithCreateButton({ label, onCreate, hidden = false, disabled = false, children }) {
  if (hidden) return children;
  return (
    <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1, width: '100%' }}>
      <Box sx={{ flex: 1, minWidth: 0 }}>{children}</Box>
      <Tooltip title={label}>
        {/* El span recibe el puntero cuando el botón está deshabilitado. */}
        <Box component="span" className="field-create-button" sx={{ flexShrink: 0 }}>
          <IconButton aria-label={label} color="primary" onMouseDown={keepFocus} onClick={onCreate} disabled={disabled} sx={BUTTON_SX}>
            <AddIcon />
          </IconButton>
        </Box>
      </Tooltip>
    </Box>
  );
}

WithCreateButton.propTypes = {
  /** Qué crea: "Nueva marca". Es el nombre accesible y la ayuda del botón. */
  label: PropTypes.string.isRequired,
  onCreate: PropTypes.func.isRequired,
  /** Sin permiso para crear: solo el campo. */
  hidden: PropTypes.bool,
  disabled: PropTypes.bool,
  children: PropTypes.node.isRequired
};
