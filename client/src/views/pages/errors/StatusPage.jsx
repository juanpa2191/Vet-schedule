import PropTypes from 'prop-types';
import { Link } from 'react-router-dom';
import { Box, Button, Paper, Typography } from '@mui/material';

export default function StatusPage({ code, title, message, children }) {
  return (
    <Paper sx={{ p: { xs: 3, sm: 6 }, textAlign: 'center', maxWidth: 560, mx: 'auto', my: 4 }}>
      <Typography variant="h1" sx={{ fontSize: '4rem', fontWeight: 700, color: 'primary.main' }}>
        {code}
      </Typography>
      <Typography variant="h3" component="h2" sx={{ mb: 1 }}>
        {title}
      </Typography>
      <Typography color="text.secondary" sx={{ mb: 3 }}>
        {message}
      </Typography>
      {children}
      <Box>
        <Button component={Link} to="/dashboard" variant="contained">
          Ir al inicio
        </Button>
      </Box>
    </Paper>
  );
}

StatusPage.propTypes = { code: PropTypes.node, title: PropTypes.string, message: PropTypes.string, children: PropTypes.node };
