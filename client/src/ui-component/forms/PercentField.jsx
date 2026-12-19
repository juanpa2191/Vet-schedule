// Porcentaje pactado (DEC-024): texto con dos decimales ("12.50"), entre 0 y `max` (100 por defecto).
import PropTypes from 'prop-types';
import { fPercentText } from 'utils/formatNumber';
import DecimalField from './DecimalField';

const formatPercent = (value) => fPercentText(value).replace(' %', '');

/** Compara textos canónicos sin Number: "100.50" > "100" por enteros y luego por decimales. */
const exceeds = (value, max) => {
  const [int, frac = ''] = String(value).split('.');
  const [maxInt, maxFrac = ''] = String(max).split('.');
  if (BigInt(int) !== BigInt(maxInt)) return BigInt(int) > BigInt(maxInt);
  return frac.padEnd(2, '0') > maxFrac.padEnd(2, '0');
};

export default function PercentField({ max = 100, rules, ...rest }) {
  return (
    <DecimalField
      {...rest}
      rules={{
        ...rules,
        validate: { max: (value) => !value || !exceeds(value, max) || `El máximo es ${max} %.`, ...rules?.validate }
      }}
      scale={2}
      format={formatPercent}
      invalidMessage="Escribe un porcentaje válido, con máximo dos decimales."
      endAdornment="%"
    />
  );
}

PercentField.propTypes = { name: PropTypes.string.isRequired, max: PropTypes.number, rules: PropTypes.object };
