// Lectura de una consulta (ADR-0010): solo lo que tiene valor, y del examen solo lo evaluado.
import PropTypes from 'prop-types';
import { Grid, Stack, Typography } from '@mui/material';
import LabelValue from 'ui-component/display/LabelValue';
import { fDateOnly } from 'utils/formatDate';
import { EXAM_STATUS_OPTIONS, EXAM_SYSTEM_LABELS } from '../consultationTerms';

const HALF = { xs: 12, sm: 6 };
const THIRD = { xs: 6, sm: 4 };
const comma = (value) => (value ? String(value).replace('.', ',') : null);
const withUnit = (value, unit) => (value === null || value === undefined || value === '' ? null : `${comma(value)} ${unit}`);

export default function ConsultationSummary({ consultation: c }) {
  const evaluated = c.exams.filter((exam) => exam.status !== 'NOT_EVALUATED' || exam.notes);
  return (
    <Stack spacing={2}>
      <Grid container spacing={2}>
        <Grid size={{ xs: 12 }}>
          <LabelValue label="Motivo" value={c.reason} />
        </Grid>
        <Grid size={{ xs: 12 }}>
          <LabelValue label="Anamnesis" value={c.anamnesis} sx={{ whiteSpace: 'pre-line' }} />
        </Grid>
        <Grid size={THIRD}>
          <LabelValue label="Peso" value={withUnit(c.weightKg, 'kg')} />
        </Grid>
        <Grid size={THIRD}>
          <LabelValue label="Temperatura" value={withUnit(c.temperatureC, '°C')} />
        </Grid>
        <Grid size={THIRD}>
          <LabelValue label="Llenado capilar" value={withUnit(c.crtSeconds, 's')} />
        </Grid>
        <Grid size={THIRD}>
          <LabelValue label="Frec. cardiaca" value={withUnit(c.heartRate, 'lpm')} />
        </Grid>
        <Grid size={THIRD}>
          <LabelValue label="Frec. respiratoria" value={withUnit(c.respiratoryRate, 'rpm')} />
        </Grid>
        <Grid size={THIRD}>
          <LabelValue label="Condición corporal" value={c.bodyCondition ? `${c.bodyCondition} de 9` : null} />
        </Grid>
        <Grid size={THIRD}>
          <LabelValue label="Deshidratación" value={withUnit(c.dehydrationPct, '%')} />
        </Grid>
        <Grid size={{ xs: 12, sm: 8 }}>
          <LabelValue label="Mucosas" value={c.mucousMembranes} />
        </Grid>
      </Grid>
      {evaluated.length > 0 && (
        <Stack spacing={0.5}>
          <Typography variant="subtitle2">Examen por sistemas</Typography>
          {evaluated.map((exam) => (
            <Typography key={exam.system} variant="body2">
              {EXAM_SYSTEM_LABELS[exam.system]}: {EXAM_STATUS_OPTIONS.find((o) => o.value === exam.status)?.label}
              {exam.notes ? ` · ${exam.notes}` : ''}
            </Typography>
          ))}
        </Stack>
      )}
      <Grid container spacing={2}>
        <Grid size={HALF}>
          <LabelValue label="Diagnóstico presuntivo" value={c.presumptiveDiagnosis} sx={{ whiteSpace: 'pre-line' }} />
        </Grid>
        <Grid size={HALF}>
          <LabelValue label="Diagnóstico final" value={c.finalDiagnosis} sx={{ whiteSpace: 'pre-line' }} />
        </Grid>
        <Grid size={HALF}>
          <LabelValue label="Plan diagnóstico" value={c.diagnosticPlan} sx={{ whiteSpace: 'pre-line' }} />
        </Grid>
        <Grid size={HALF}>
          <LabelValue label="Plan terapéutico" value={c.therapeuticPlan} sx={{ whiteSpace: 'pre-line' }} />
        </Grid>
        <Grid size={HALF}>
          <LabelValue label="Próximo control" value={c.nextControlDate ? fDateOnly(c.nextControlDate) : null} />
        </Grid>
      </Grid>
    </Stack>
  );
}

ConsultationSummary.propTypes = { consultation: PropTypes.object.isRequired };
