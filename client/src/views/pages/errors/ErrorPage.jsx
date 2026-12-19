import PropTypes from 'prop-types';
import { Box } from '@mui/material';
import StatusPage from './StatusPage';

// `detail` solo llega en desarrollo (ErrorBoundary): nunca se muestra el stack en producción.
export default function ErrorPage({ detail }) {
  return (
    <StatusPage
      code="Error"
      title="Algo salió mal"
      message="Ocurrió un error inesperado al mostrar esta página. Recarga o vuelve al inicio."
    >
      {detail && (
        <Box
          component="pre"
          sx={{
            textAlign: 'left',
            fontSize: 12,
            overflow: 'auto',
            maxHeight: 240,
            bgcolor: 'background.default',
            p: 2,
            borderRadius: 1,
            mb: 3
          }}
        >
          {detail}
        </Box>
      )}
    </StatusPage>
  );
}

ErrorPage.propTypes = { detail: PropTypes.string };
