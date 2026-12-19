// Elegir una entre pocas opciones (2 a 5) que conviene ver todas a la vez. Con más opciones, o si
// la lista crece, se usa SearchSelect. En el teléfono las opciones van una debajo de otra.
import PropTypes from 'prop-types';
import { useController, useFormContext } from 'react-hook-form';
import { FormControl, FormControlLabel, FormHelperText, FormLabel, Radio, RadioGroup } from '@mui/material';

export default function RadioGroupField({ name, label, rules, options, helperText, disabled }) {
  const { control } = useFormContext();
  const { field, fieldState } = useController({ name, control, rules });
  const labelId = `${name}-label`;
  return (
    <FormControl error={Boolean(fieldState.error)} disabled={disabled} required={Boolean(rules?.required)}>
      <FormLabel id={labelId}>{label}</FormLabel>
      <RadioGroup
        aria-labelledby={labelId}
        name={field.name}
        value={field.value === null || field.value === undefined ? '' : String(field.value)}
        onChange={(e) => {
          const option = options.find((item) => String(item.value) === e.target.value);
          field.onChange(option ? option.value : null);
        }}
        onBlur={field.onBlur}
        sx={{ flexDirection: { xs: 'column', sm: 'row' } }}
      >
        {options.map((option) => (
          <FormControlLabel key={option.value} value={String(option.value)} control={<Radio />} label={option.label} />
        ))}
      </RadioGroup>
      {(fieldState.error || helperText) && <FormHelperText>{fieldState.error?.message ?? helperText}</FormHelperText>}
    </FormControl>
  );
}

RadioGroupField.propTypes = {
  name: PropTypes.string.isRequired,
  label: PropTypes.node.isRequired,
  rules: PropTypes.object,
  options: PropTypes.arrayOf(PropTypes.shape({ value: PropTypes.oneOfType([PropTypes.string, PropTypes.number]), label: PropTypes.node }))
    .isRequired,
  helperText: PropTypes.node,
  disabled: PropTypes.bool
};
