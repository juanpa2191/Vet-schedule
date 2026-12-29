// Diálogo de crear y editar de MasterPage (DEC-021). Abre con newItem(initial) o editItem(row), desde la ref.
// `initial` llena campos al crear; `onCreated(id, valores)` avisa solo al crear (DEC-052).
// `fields`: [{ name, label, type: 'text'|'textarea'|'number'|'money'|'select', required, maxLength, min, max,
// loadOptions(includeId) u options fijas para 'select', editable: false para lo que no se cambia al editar,
// grid }]. 'money' es un importe en texto con dos decimales (DEC-024).
// Clave de idempotencia nueva al abrir para crear y null al editar (DEC-016).
import PropTypes from 'prop-types';
import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { Grid } from '@mui/material';
import BaseDialog from 'ui-component/extended/BaseDialog';
import GenericFormSection from 'ui-component/extended/GenericFormSection';
import MoneyField from 'ui-component/forms/MoneyField';
import NumberField from 'ui-component/forms/NumberField';
import SearchSelect from 'ui-component/forms/SearchSelect';
import { newIdempotencyKey } from 'utils/idempotency';
import { apiErrorMessage, showError, showSuccess } from 'services/ToastService';

const emptyValues = (idField, fields) => ({
  [idField]: null,
  ...Object.fromEntries(fields.map((field) => [field.name, field.type === 'number' || field.type === 'select' ? null : '']))
});

const fieldRules = (field) => ({
  ...(field.required ? { required: 'Este campo es requerido.' } : {}),
  ...(field.maxLength ? { maxLength: { value: field.maxLength, message: `Máximo ${field.maxLength} caracteres.` } } : {})
});

function MasterField({ field, options, disabled }) {
  const rules = fieldRules(field);
  if (field.type === 'number') {
    return <NumberField name={field.name} label={field.label} rules={rules} min={field.min} max={field.max} helperText={field.helperText} disabled={disabled} />;
  }
  if (field.type === 'money') {
    return <MoneyField name={field.name} label={field.label} rules={rules} helperText={field.helperText} disabled={disabled} />;
  }
  if (field.type === 'select') {
    return (
      <SearchSelect name={field.name} label={field.label} rules={rules} options={field.options ?? options ?? []} helperText={field.helperText} disabled={disabled} />
    );
  }
  return (
    <GenericFormSection
      fields={[{ name: field.name, label: field.label, type: field.type === 'textarea' ? 'textarea' : 'text', rules, helperText: field.helperText }]}
      disabled={disabled}
    />
  );
}

MasterField.propTypes = { field: PropTypes.object.isRequired, options: PropTypes.array, disabled: PropTypes.bool };

const MasterDialog = forwardRef(function MasterDialog({ api, idField, fields, label, feminine = false, onSaved, onCreated }, ref) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [options, setOptions] = useState({});
  const idempotencyKey = useRef(null);
  const methods = useForm({ defaultValues: emptyValues(idField, fields) });
  const editing = Boolean(methods.watch(idField));

  // Opciones de los selectores; al editar, incluyen la elegida aunque esté inactiva (DEC-018).
  const loadOptions = async (values) => {
    const loaded = await Promise.all(
      fields.filter((field) => field.type === 'select' && field.loadOptions).map(async (field) => [field.name, await field.loadOptions(values[field.name] ?? undefined)])
    );
    setOptions(Object.fromEntries(loaded));
  };

  useImperativeHandle(ref, () => ({
    async newItem(initial = {}) {
      idempotencyKey.current = newIdempotencyKey();
      const empty = { ...emptyValues(idField, fields), ...initial };
      methods.reset(empty);
      setOpen(true);
      setLoading(true);
      try {
        await loadOptions(empty);
      } catch (err) {
        showError(apiErrorMessage(err, 'No se pudieron cargar las opciones.'));
        setOpen(false);
      } finally {
        setLoading(false);
      }
    },
    async editItem(row) {
      idempotencyKey.current = null;
      methods.reset({ ...emptyValues(idField, fields), [idField]: row[idField] });
      setOpen(true);
      setLoading(true);
      try {
        const { data } = await api.get(row[idField]);
        const values = { [idField]: data[idField], ...Object.fromEntries(fields.map((field) => [field.name, data[field.name] ?? emptyValues(idField, [field])[field.name]])) };
        await loadOptions(values);
        methods.reset(values);
      } catch (err) {
        showError(apiErrorMessage(err, `No se pudo cargar ${feminine ? 'la' : 'el'} ${label}.`));
        setOpen(false);
      } finally {
        setLoading(false);
      }
    }
  }));

  const onSubmit = methods.handleSubmit(async (values) => {
    try {
      // La misma clave en cada intento de este formulario, también tras corregir un error.
      const { data } = await api.save(values, idempotencyKey.current);
      showSuccess(data.message);
      setOpen(false);
      onSaved?.();
      if (!values[idField] && data[idField]) onCreated?.(data[idField], values);
    } catch (err) {
      showError(apiErrorMessage(err, `No se pudo guardar ${feminine ? 'la' : 'el'} ${label}.`));
    }
  });

  let title = `Editar ${label}`;
  if (!editing) title = `${feminine ? 'Nueva' : 'Nuevo'} ${label}`;

  return (
    <BaseDialog open={open} title={title} onClose={() => setOpen(false)} onSubmit={onSubmit} loading={loading} saving={methods.formState.isSubmitting}>
      <FormProvider {...methods}>
        <Grid container spacing={2}>
          {fields.map((field) => (
            <Grid key={field.name} size={field.grid ?? { xs: 12 }}>
              <MasterField field={field} options={options[field.name]} disabled={editing && field.editable === false} />
            </Grid>
          ))}
        </Grid>
      </FormProvider>
    </BaseDialog>
  );
});

MasterDialog.propTypes = {
  api: PropTypes.shape({ get: PropTypes.func.isRequired, save: PropTypes.func.isRequired }).isRequired,
  idField: PropTypes.string.isRequired,
  fields: PropTypes.array.isRequired,
  label: PropTypes.string.isRequired,
  feminine: PropTypes.bool,
  onSaved: PropTypes.func,
  onCreated: PropTypes.func
};

export default MasterDialog;
