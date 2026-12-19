// Curva de peso de la mascota (ADR-0010, decisión 7): las consultas cerradas con peso. El servidor
// manda el peso como texto ("12.500"); el gráfico necesita el número solo para dibujar.
import PropTypes from 'prop-types';
import { useEffect, useState } from 'react';
import { getPetWeightHistoryAPI } from 'api/requests/consultationsApi';
import ChartCard from 'ui-component/charts/ChartCard';
import { fDateOnly } from 'utils/formatDate';

const kg = (value) => `${String(value).replace('.', ',')} kg`;

export default function WeightCurve({ petId, reloadKey = 0 }) {
  const [points, setPoints] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    getPetWeightHistoryAPI(petId)
      .then(({ data }) => active && setPoints(data))
      .catch(() => active && setPoints([]))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [petId, reloadKey]);

  return (
    <ChartCard
      title="Peso"
      subtitle={points.length ? `Último: ${kg(points.at(-1).weightKg)}` : undefined}
      type="line"
      labels={points.map((point) => fDateOnly(String(point.attendedAt).slice(0, 10)))}
      series={[{ label: 'Peso (kg)', data: points.map((point) => Number(point.weightKg)) }]}
      valueFormatter={(value) => kg(value)}
      height={220}
      loading={loading}
      emptyText="El peso aparece aquí cuando se cierra una consulta que lo tiene."
    />
  );
}

WeightCurve.propTypes = { petId: PropTypes.string.isRequired, reloadKey: PropTypes.number };
