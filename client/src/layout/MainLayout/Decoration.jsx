// Banda de color de Dandelion: degradado de marca de 400 px con la ola decorativa abajo.
import { Box } from '@mui/material';
import { brandGradient } from 'themes/brandGradient';

export default function Decoration() {
  return (
    <Box aria-hidden sx={{ position: 'fixed', inset: 0, bgcolor: 'background.default', zIndex: -1 }}>
      <Box sx={(theme) => ({ position: 'absolute', top: 0, left: 0, width: '100%', height: 400, backgroundImage: brandGradient(theme) })}>
        <Box
          component="img"
          src="/images/decoration_light.svg"
          alt=""
          sx={(theme) => ({
            position: 'absolute',
            left: -2,
            bottom: -32,
            width: '100%',
            transform: 'scale(1.1, 0.8)',
            transformOrigin: 'bottom',
            display: { xs: 'none', sm: 'block' },
            ...theme.applyStyles('dark', { content: 'url(/images/decoration_dark.svg)' })
          })}
        />
      </Box>
    </Box>
  );
}
