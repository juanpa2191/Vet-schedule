// Indicador del inicio (KPI): título, cifra principal y, opcional, la variación con su sentido.
// La cifra llega ya formateada (fMoneyText, fNumber, fPercentText): el componente no calcula.
// El color de la variación acompaña al texto ("+12 % vs. mes anterior"), nunca va solo.
import PropTypes from 'prop-types';
import { Box, Card, CardActionArea, CardContent, Skeleton, Stack, Typography } from '@mui/material';
import TrendingUpIcon from '@mui/icons-material/TrendingUp';
import TrendingDownIcon from '@mui/icons-material/TrendingDown';
import TrendingFlatIcon from '@mui/icons-material/TrendingFlat';

const TREND = {
  up: { icon: TrendingUpIcon, color: 'success.main' },
  down: { icon: TrendingDownIcon, color: 'error.main' },
  flat: { icon: TrendingFlatIcon, color: 'text.secondary' }
};

export default function StatCard({ title, value, icon: Icon, color = 'primary', trend, trendLabel, caption, loading = false, onClick }) {
  const Trend = trend ? TREND[trend] : null;
  const content = (
    <CardContent>
      <Stack direction="row" spacing={2} sx={{ alignItems: 'flex-start', justifyContent: 'space-between' }}>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="subtitle2" color="text.secondary" component="p">
            {title}
          </Typography>
          {loading ? (
            <Skeleton variant="text" width={120} sx={{ fontSize: '1.75rem' }} />
          ) : (
            <Typography variant="h2" component="p" sx={{ mt: 0.5, fontVariantNumeric: 'tabular-nums', overflowWrap: 'anywhere' }}>
              {value}
            </Typography>
          )}
        </Box>
        {Icon && (
          <Box
            sx={(theme) => ({
              flexShrink: 0,
              width: 44,
              height: 44,
              borderRadius: 2,
              display: 'grid',
              placeItems: 'center',
              color: theme.vars.palette[color].main,
              backgroundColor: `rgba(${theme.vars.palette[color].mainChannel} / 0.12)`
            })}
          >
            <Icon aria-hidden />
          </Box>
        )}
      </Stack>
      {(Trend || caption) && !loading && (
        <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', mt: 1.5 }}>
          {Trend && <Trend.icon fontSize="small" sx={{ color: Trend.color }} aria-hidden />}
          {trendLabel && (
            <Typography variant="caption" sx={{ color: Trend?.color ?? 'text.secondary', fontWeight: 600 }}>
              {trendLabel}
            </Typography>
          )}
          {caption && (
            <Typography variant="caption" color="text.secondary">
              {caption}
            </Typography>
          )}
        </Stack>
      )}
    </CardContent>
  );

  return (
    <Card variant="outlined" sx={{ height: '100%' }}>
      {onClick ? (
        <CardActionArea onClick={onClick} sx={{ height: '100%' }}>
          {content}
        </CardActionArea>
      ) : (
        content
      )}
    </Card>
  );
}

StatCard.propTypes = {
  title: PropTypes.node.isRequired,
  value: PropTypes.node,
  icon: PropTypes.elementType,
  color: PropTypes.oneOf(['primary', 'secondary', 'success', 'warning', 'error', 'info']),
  trend: PropTypes.oneOf(['up', 'down', 'flat']),
  trendLabel: PropTypes.node,
  caption: PropTypes.node,
  loading: PropTypes.bool,
  onClick: PropTypes.func
};
