// Botón Exportar de un listado (DEC-027): Excel o PDF con los filtros, el orden y la pestaña actuales.
// Deshabilitado con el listado vacío o cargando, con un tooltip que lo explica.
import PropTypes from 'prop-types';
import { useState } from 'react';
import { Button, ListItemIcon, Menu, MenuItem, Tooltip } from '@mui/material';
import FileDownloadIcon from '@mui/icons-material/FileDownload';
import GridOnIcon from '@mui/icons-material/GridOn';
import PictureAsPdfIcon from '@mui/icons-material/PictureAsPdf';
import { blobErrorMessage, saveBlobResponse } from 'utils/download';
import { showError } from 'services/ToastService';

const FORMATS = [
  { format: 'xlsx', label: 'Excel', icon: <GridOnIcon fontSize="small" /> },
  { format: 'pdf', label: 'PDF', icon: <PictureAsPdfIcon fontSize="small" /> }
];

export default function ExportButton({ request, params, disabled = false, fileName = 'reporte' }) {
  const [anchor, setAnchor] = useState(null);
  const [busy, setBusy] = useState(false);

  const run = async (format) => {
    setAnchor(null);
    setBusy(true);
    try {
      saveBlobResponse(await request({ ...params, format }), `${fileName}.${format}`);
    } catch (err) {
      showError(await blobErrorMessage(err, 'No se pudo generar el reporte.'));
    } finally {
      setBusy(false);
    }
  };

  const blocked = disabled || busy;
  return (
    <>
      <Tooltip title={disabled ? 'No hay registros para exportar con estos filtros.' : ''}>
        <span>
          <Button variant="outlined" startIcon={<FileDownloadIcon />} disabled={blocked} onClick={(e) => setAnchor(e.currentTarget)}>
            {busy ? 'Generando…' : 'Exportar'}
          </Button>
        </span>
      </Tooltip>
      <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)}>
        {FORMATS.map((item) => (
          <MenuItem key={item.format} onClick={() => run(item.format)}>
            <ListItemIcon>{item.icon}</ListItemIcon>
            {item.label}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}

ExportButton.propTypes = {
  request: PropTypes.func.isRequired,
  params: PropTypes.object.isRequired,
  disabled: PropTypes.bool,
  fileName: PropTypes.string
};
