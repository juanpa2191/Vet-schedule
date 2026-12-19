// Botón Filtros con el número de filtros activos, que abre FilterPopper (DEC-022).
import PropTypes from 'prop-types';
import { useState } from 'react';
import { Badge, Button } from '@mui/material';
import FilterListIcon from '@mui/icons-material/FilterList';
import FilterPopper from './FilterPopper';

export default function FilterButton({ fields, filters }) {
  const [anchor, setAnchor] = useState(null);
  return (
    <>
      <Badge color="primary" badgeContent={filters.activeCount} overlap="rectangular">
        <Button variant="outlined" startIcon={<FilterListIcon />} onClick={(e) => setAnchor(e.currentTarget)} aria-haspopup="dialog">
          Filtros
        </Button>
      </Badge>
      <FilterPopper anchorEl={anchor} onClose={() => setAnchor(null)} fields={fields} filters={filters} />
    </>
  );
}

FilterButton.propTypes = { fields: PropTypes.array.isRequired, filters: PropTypes.object.isRequired };
