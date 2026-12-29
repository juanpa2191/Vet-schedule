// Filtros de un listado en tarjetas (DEC-051): botón con el número de filtros activos que abre FilterSheet
// y, con filtros puestos, "Limpiar" al lado. Desde `md` no se muestra: la tabla los lleva en su encabezado.
import PropTypes from 'prop-types';
import { useEffect, useState } from 'react';
import { Badge, Button, Stack, useMediaQuery } from '@mui/material';
import FilterListIcon from '@mui/icons-material/FilterList';
import FilterSheet from './FilterSheet';

export default function FilterButton({ fields, filters }) {
  const isMobile = useMediaQuery((theme) => theme.breakpoints.down('md'));
  const [open, setOpen] = useState(false);
  const { cancel } = filters;

  // Si la pantalla se ensancha con el panel abierto, lo que no se aplicó se descarta.
  useEffect(() => {
    if (isMobile || !open) return;
    cancel();
    setOpen(false);
  }, [isMobile, open, cancel]);

  if (!isMobile) return null;
  return (
    <Stack direction="row" spacing={1.5} sx={{ alignSelf: 'flex-start' }}>
      <Badge color="primary" badgeContent={filters.activeCount} overlap="rectangular">
        <Button
          variant="outlined"
          startIcon={<FilterListIcon />}
          onClick={() => {
            filters.edit();
            setOpen(true);
          }}
          aria-haspopup="dialog"
        >
          Filtros
        </Button>
      </Badge>
      {filters.activeCount > 0 && (
        <Button color="inherit" onClick={filters.clear}>
          Limpiar
        </Button>
      )}
      <FilterSheet open={open} onClose={() => setOpen(false)} fields={fields} filters={filters} />
    </Stack>
  );
}

FilterButton.propTypes = { fields: PropTypes.array.isRequired, filters: PropTypes.object.isRequired };
