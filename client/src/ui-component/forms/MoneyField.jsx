// Importe (DEC-024): el formulario guarda el texto que recibe el servidor ("1234.50"), con dos
// decimales. Se muestra "1.234,50" con el signo $ delante.
import PropTypes from 'prop-types';
import { fMoneyText } from 'utils/formatNumber';
import DecimalField from './DecimalField';

const formatMoney = (value) => fMoneyText(value, { symbol: false });

export default function MoneyField({ allowNegative = false, ...rest }) {
  return (
    <DecimalField
      {...rest}
      scale={2}
      allowNegative={allowNegative}
      format={formatMoney}
      invalidMessage="Escribe un importe válido, con máximo dos decimales."
      startAdornment="$"
    />
  );
}

MoneyField.propTypes = { name: PropTypes.string.isRequired, allowNegative: PropTypes.bool };
