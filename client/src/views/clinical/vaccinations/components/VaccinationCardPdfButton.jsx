// Botón "Carnet en PDF" de la ficha de la mascota (ADR-0011, decisión 6): descarga el carnet de vacunas
// y desparasitación que arma el servidor. Solo se muestra con el permiso de imprimir el carnet.
import PropTypes from 'prop-types';
import { useState } from 'react';
import { Button } from '@mui/material';
import { getVaccinationCardPdfAPI } from 'api/requests/vaccinationsApi';
import useCanDo from 'hooks/useCanDo';
import { blobErrorMessage, downloadBlob } from 'utils/download';
import { showError } from 'services/ToastService';

/** El nombre que manda el servidor en Content-Disposition, o uno con el número de historia. */
const fileNameOf = (headers, recordNumber) => {
  const match = /filename="([^"]+)"/.exec(headers?.['content-disposition'] ?? '');
  return match ? match[1] : `carnet-${recordNumber}.pdf`;
};

export default function VaccinationCardPdfButton({ pet }) {
  const canDo = useCanDo();
  const [downloading, setDownloading] = useState(false);
  if (!canDo('clinical.vaccinations.printCard')) return null;

  const download = async () => {
    setDownloading(true);
    try {
      const { data, headers } = await getVaccinationCardPdfAPI(pet.petId);
      downloadBlob(data, fileNameOf(headers, pet.recordNumber));
    } catch (err) {
      showError(await blobErrorMessage(err, 'No se pudo generar el carnet en PDF.'));
    } finally {
      setDownloading(false);
    }
  };

  return (
    <Button size="small" variant="outlined" onClick={download} disabled={downloading} sx={{ minHeight: 44 }}>
      Carnet en PDF
    </Button>
  );
}

VaccinationCardPdfButton.propTypes = {
  pet: PropTypes.shape({ petId: PropTypes.string.isRequired, recordNumber: PropTypes.number }).isRequired
};
