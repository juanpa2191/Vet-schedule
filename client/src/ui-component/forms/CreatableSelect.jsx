// SearchSelect de un catálogo del patrón maestro con "+" para crear un registro sin salir del
// formulario (DEC-052). `catalog` es su declaración, la misma que usa su pantalla. Lo creado queda
// elegido; `onCreated(opción)` lo agrega a las opciones, que son de quien lo usa. Sin el permiso
// `<permissions>.create`, es un SearchSelect normal.
import PropTypes from 'prop-types';
import { useRef } from 'react';
import { useFormContext } from 'react-hook-form';
import useCanDo from 'hooks/useCanDo';
import useLazyDialog from 'hooks/useLazyDialog';
import MasterDialog from 'ui-component/extended/MasterDialog';
import SearchSelect from './SearchSelect';
import WithCreateButton from './WithCreateButton';

export default function CreatableSelect({ catalog, onCreated, ...props }) {
  const { api, idField, label, feminine, permissions, formFields } = catalog;
  const { name, multiple } = props;
  const canCreate = useCanDo()(`${permissions}.create`);
  const { getValues, setValue } = useFormContext();
  const typed = useRef('');
  const dialog = useLazyDialog();

  const handleCreated = async (id, values) => {
    // La opción se lee del servidor; si esa lectura falla, el registro ya existe igual.
    const options = await api
      .select({ includeId: id })
      .then(({ data }) => data)
      .catch(() => []);
    onCreated(options.find((o) => o.value === id) ?? { value: id, label: values.name.trim() });
    setValue(name, multiple ? [...(getValues(name) ?? []), id] : id, { shouldDirty: true, shouldValidate: true });
  };

  return (
    <>
      <WithCreateButton
        label={`${feminine ? 'Nueva' : 'Nuevo'} ${label}`}
        hidden={!canCreate}
        disabled={props.disabled}
        onCreate={() => dialog.openNew(typed.current ? { name: typed.current } : {})}
      >
        <SearchSelect
          noOptionsText={canCreate ? 'Sin resultados. Usa + para agregar.' : undefined}
          {...props}
          onQueryChange={(text) => {
            typed.current = text.trim();
          }}
        />
      </WithCreateButton>
      {dialog.mounted && (
        <MasterDialog
          ref={dialog.ref}
          api={api}
          idField={idField}
          fields={formFields}
          label={label}
          feminine={feminine}
          onCreated={handleCreated}
        />
      )}
    </>
  );
}

CreatableSelect.propTypes = {
  catalog: PropTypes.shape({
    api: PropTypes.object.isRequired,
    idField: PropTypes.string.isRequired,
    label: PropTypes.string.isRequired,
    feminine: PropTypes.bool,
    formFields: PropTypes.array.isRequired,
    permissions: PropTypes.string.isRequired
  }).isRequired,
  onCreated: PropTypes.func.isRequired,
  name: PropTypes.string.isRequired,
  multiple: PropTypes.bool,
  size: PropTypes.oneOf(['small', 'medium']),
  disabled: PropTypes.bool
};
