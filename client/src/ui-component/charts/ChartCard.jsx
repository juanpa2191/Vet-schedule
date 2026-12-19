// Gráfico en una tarjeta: líneas (evolución en el tiempo), barras (comparar categorías) o dona
// (partes de un total, pocas categorías). Sobre @mui/x-charts, con los colores de la paleta del
// modo activo (claro u oscuro, DEC-029). El componente no calcula: dibuja los valores que entrega el
// servidor y los muestra con `valueFormatter` (fMoneyText, fNumber…). Sin datos, explica por qué.
// Móvil primero (DEC-040): la leyenda va abajo y el alto baja en el teléfono.
import PropTypes from 'prop-types';
import { Card, CardContent, Skeleton, Stack, Typography, useColorScheme, useMediaQuery } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { BarChart } from '@mui/x-charts/BarChart';
import { LineChart } from '@mui/x-charts/LineChart';
import { PieChart } from '@mui/x-charts/PieChart';

const COLOR_KEYS = ['primary', 'secondary', 'success', 'warning', 'error', 'info'];

/** Paleta del esquema activo: con variables CSS, theme.palette es siempre la clara (DEC-038). */
const useSchemePalette = () => {
  const theme = useTheme();
  const { mode, systemMode } = useColorScheme();
  const scheme = (mode === 'system' ? systemMode : mode) ?? 'light';
  return theme.colorSchemes?.[scheme]?.palette ?? theme.palette;
};

export default function ChartCard({
  title,
  subtitle,
  type = 'line',
  labels = [],
  series = [],
  data = [],
  valueFormatter,
  height = 300,
  loading = false,
  emptyText = 'Todavía no hay datos para este gráfico.',
  action
}) {
  const palette = useSchemePalette();
  const isPhone = useMediaQuery((theme) => theme.breakpoints.down('md'));
  const chartHeight = isPhone ? Math.min(height, 240) : height;
  const colorOf = (key, index) => palette[key ?? COLOR_KEYS[index % COLOR_KEYS.length]]?.main;
  const legend = { legend: { position: { vertical: 'bottom', horizontal: 'center' } } };
  const isEmpty = type === 'donut' ? data.length === 0 : series.every((serie) => !serie.data?.length);

  let chart;
  if (type === 'donut') {
    chart = (
      <PieChart
        height={chartHeight}
        series={[
          {
            data: data.map((item, index) => ({ id: index, value: item.value, label: item.label, color: colorOf(item.color, index) })),
            innerRadius: '55%',
            paddingAngle: 1.5,
            cornerRadius: 4,
            valueFormatter: valueFormatter ? (item) => valueFormatter(item.value) : undefined
          }
        ]}
        slotProps={legend}
      />
    );
  } else {
    const Chart = type === 'bar' ? BarChart : LineChart;
    chart = (
      <Chart
        height={chartHeight}
        xAxis={[{ scaleType: type === 'bar' ? 'band' : 'point', data: labels }]}
        yAxis={[{ valueFormatter: valueFormatter ? (value) => valueFormatter(value) : undefined, width: 72 }]}
        series={series.map((serie, index) => ({
          data: serie.data,
          label: serie.label,
          color: colorOf(serie.color, index),
          valueFormatter: valueFormatter ? (value) => (value === null ? '' : valueFormatter(value)) : undefined,
          ...(type === 'line' ? { area: Boolean(serie.area), showMark: labels.length <= 12, curve: 'monotoneX' } : {})
        }))}
        hideLegend={series.length < 2}
        slotProps={legend}
        grid={{ horizontal: true }}
      />
    );
  }

  let body = chart;
  if (loading) body = <Skeleton variant="rounded" height={chartHeight} />;
  else if (isEmpty)
    body = (
      <Stack sx={{ height: chartHeight, alignItems: 'center', justifyContent: 'center' }}>
        <Typography color="text.secondary">{emptyText}</Typography>
      </Stack>
    );

  return (
    <Card variant="outlined" sx={{ height: '100%' }}>
      <CardContent>
        <Stack direction="row" sx={{ alignItems: 'flex-start', justifyContent: 'space-between', mb: 1, gap: 1 }}>
          <div>
            <Typography variant="h5" component="h3">
              {title}
            </Typography>
            {subtitle && (
              <Typography variant="caption" color="text.secondary">
                {subtitle}
              </Typography>
            )}
          </div>
          {action}
        </Stack>
        {body}
      </CardContent>
    </Card>
  );
}

ChartCard.propTypes = {
  title: PropTypes.node.isRequired,
  subtitle: PropTypes.node,
  type: PropTypes.oneOf(['line', 'bar', 'donut']),
  labels: PropTypes.arrayOf(PropTypes.oneOfType([PropTypes.string, PropTypes.number])),
  series: PropTypes.arrayOf(
    PropTypes.shape({ label: PropTypes.string, data: PropTypes.arrayOf(PropTypes.number), color: PropTypes.oneOf(COLOR_KEYS), area: PropTypes.bool })
  ),
  data: PropTypes.arrayOf(PropTypes.shape({ label: PropTypes.string, value: PropTypes.number, color: PropTypes.oneOf(COLOR_KEYS) })),
  valueFormatter: PropTypes.func,
  height: PropTypes.number,
  loading: PropTypes.bool,
  emptyText: PropTypes.string,
  action: PropTypes.node
};
