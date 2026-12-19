// Medida con unidad (peso, temperatura, segundos) conectada a react-hook-form: se escribe con coma
// ("12,5") y el formulario guarda el texto canónico que recibe el servidor ("12.500"), como los
// importes (DEC-024). Los rangos los valida el servidor; aquí solo el formato y los decimales.
import PropTypes from 'prop-types';
import { decimalInputText } from 'utils/decimalInput';
import DecimalField from './DecimalField';

export default function MeasureField({ scale = 2, unit, ...rest }) {
  return (
    <DecimalField
      {...rest}
      scale={scale}
      format={decimalInputText}
      invalidMessage={`Escribe un número con máximo ${scale} ${scale === 1 ? 'decimal' : 'decimales'}.`}
      endAdornment={unit}
    />
  );
}

MeasureField.propTypes = {
  name: PropTypes.string.isRequired,
  label: PropTypes.node,
  rules: PropTypes.object,
  scale: PropTypes.number,
  unit: PropTypes.node,
  helperText: PropTypes.node
};
