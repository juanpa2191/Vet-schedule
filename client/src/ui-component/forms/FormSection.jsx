// Sección de un formulario (DESIGN_SYSTEM, "Componentes"): título corto en sustantivo y, si la
// sección es una colección, el botón "Agregar …" en su encabezado, a la derecha. Sin permiso para
// agregar, no se pasa `onAdd` y el botón no aparece. Los campos van en una columna en el teléfono.
import PropTypes from 'prop-types';
import { Button, Grid } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import SubCard from 'ui-component/cards/SubCard';

export default function FormSection({ title, onAdd, addLabel = 'Agregar', children, grid = true, sx }) {
  const action = onAdd && (
    <Button size="small" startIcon={<AddIcon />} onClick={onAdd} sx={{ minHeight: 36 }}>
      {addLabel}
    </Button>
  );
  return (
    <SubCard title={title} action={action} sx={sx}>
      {grid ? (
        <Grid container spacing={2}>
          {children}
        </Grid>
      ) : (
        children
      )}
    </SubCard>
  );
}

FormSection.propTypes = {
  title: PropTypes.node.isRequired,
  onAdd: PropTypes.func,
  addLabel: PropTypes.string,
  children: PropTypes.node,
  grid: PropTypes.bool,
  sx: PropTypes.object
};
