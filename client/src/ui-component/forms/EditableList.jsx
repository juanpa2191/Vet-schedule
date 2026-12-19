// Colección de filas cortas dentro de un registro (FRONTEND_STANDARD, "Colecciones"; DESIGN_SYSTEM):
// teléfonos de un cliente, ítems de una factura. Las filas viven en el formulario del padre
// (useFieldArray) y se guardan con él, en la misma petición; el servidor sincroniza por diferencia.
// Móvil primero (DEC-040): en el teléfono cada fila es una tarjeta con sus campos en columna; desde md,
// una tabla con encabezado y las etiquetas de los campos ocultas a la vista (siguen para el lector de
// pantalla). Cada columna dibuja su campo con los de forms/ (`render: ({ name, label }) => …`).
import PropTypes from 'prop-types';
import { get, useFieldArray, useFormContext, useFormState } from 'react-hook-form';
import { Box, IconButton, Tooltip, Typography } from '@mui/material';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import FormSection from './FormSection';

const REMOVE_COLUMN = '48px';
// Oculto a la vista, no al lector de pantalla.
const VISUALLY_HIDDEN = { position: 'absolute', width: '1px', height: '1px', padding: 0, margin: '-1px', overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap', border: 0 };

export default function EditableList({
  name,
  title,
  columns,
  newRow,
  addLabel = 'Agregar',
  rowLabel = 'Fila',
  canAdd = true,
  canRemove = true,
  min = 0,
  minMessage,
  max,
  emptyText = 'Todavía no hay filas.',
  footer
}) {
  const { control } = useFormContext();
  // react-hook-form no aplica minLength a un arreglo vacío: el vacío lo cubre required.
  const minText = minMessage ?? `Agrega al menos ${min}.`;
  const rules = min > 0 ? { required: minText, minLength: { value: min, message: minText } } : undefined;
  const { fields, append, remove } = useFieldArray({ control, name, rules });
  const { errors } = useFormState({ control, name });
  const listError = get(errors, name);
  const listMessage = listError?.root?.message ?? listError?.message;

  const full = max !== undefined && fields.length >= max;
  const onAdd = canAdd && !full ? () => append(typeof newRow === 'function' ? newRow() : { ...newRow }) : undefined;
  const template = [...columns.map((column) => column.width ?? '1fr'), ...(canRemove ? [REMOVE_COLUMN] : [])].join(' ');

  return (
    <FormSection title={title} onAdd={onAdd} addLabel={addLabel} grid={false}>
      {fields.length === 0 ? (
        <Typography color="text.secondary" sx={{ py: 2, textAlign: 'center' }}>
          {emptyText}
        </Typography>
      ) : (
        <Box>
          <Box
            aria-hidden
            sx={{
              display: { xs: 'none', md: 'grid' },
              gridTemplateColumns: template,
              gap: 1.5,
              px: 1,
              pb: 1,
              borderBottom: 1,
              borderColor: 'divider'
            }}
          >
            {columns.map((column) => (
              <Typography key={column.name} variant="subtitle2" color="text.secondary" sx={{ textAlign: column.align ?? 'left' }}>
                {column.label}
              </Typography>
            ))}
          </Box>
          {fields.map((field, index) => {
            const label = `${rowLabel} ${index + 1}`;
            return (
              <Box
                key={field.id}
                role="group"
                aria-label={label}
                sx={(theme) => ({
                  position: 'relative',
                  display: 'grid',
                  gap: 1.5,
                  p: 1.5,
                  mb: 1.5,
                  border: 1,
                  borderColor: 'divider',
                  borderRadius: 2,
                  [theme.breakpoints.up('md')]: {
                    gridTemplateColumns: template,
                    alignItems: 'start',
                    p: 1,
                    mb: 0,
                    border: 0,
                    borderBottom: 1,
                    borderColor: 'divider',
                    borderRadius: 0,
                    // La etiqueta ya está en el encabezado: se oculta a la vista, no al lector de pantalla.
                    '& .MuiInputLabel-root, & .MuiFormLabel-root': VISUALLY_HIDDEN,
                    '& fieldset > legend': { display: 'none' }
                  }
                })}
              >
                <Typography variant="subtitle2" sx={{ display: { md: 'none' }, pr: canRemove ? 5 : 0 }}>
                  {label}
                </Typography>
                {columns.map((column) => (
                  <Box key={column.name} sx={{ minWidth: 0 }}>
                    {column.render({ name: `${name}.${index}.${column.name}`, label: column.label, index })}
                  </Box>
                ))}
                {canRemove && (
                  <Box sx={{ position: { xs: 'absolute', md: 'static' }, top: 4, right: 4, pt: { md: 0.25 } }}>
                    <Tooltip title={`Quitar ${label.toLowerCase()}`}>
                      <span>
                        <IconButton
                          aria-label={`Quitar ${label.toLowerCase()}`}
                          color="error"
                          disabled={fields.length <= min}
                          onClick={() => remove(index)}
                          sx={{ width: 44, height: 44 }}
                        >
                          <DeleteOutlineIcon />
                        </IconButton>
                      </span>
                    </Tooltip>
                  </Box>
                )}
              </Box>
            );
          })}
        </Box>
      )}
      {listMessage && (
        <Typography role="alert" color="error" variant="caption" component="p" sx={{ mt: 1 }}>
          {listMessage}
        </Typography>
      )}
      {footer && <Box sx={{ mt: 1.5 }}>{footer}</Box>}
    </FormSection>
  );
}

EditableList.propTypes = {
  /** Ruta del arreglo en el formulario del padre ("phones", "items"). */
  name: PropTypes.string.isRequired,
  title: PropTypes.node.isRequired,
  /** Una por campo de la fila: `render` recibe el `name` completo (`items.0.amount`) y la etiqueta. */
  columns: PropTypes.arrayOf(
    PropTypes.shape({
      name: PropTypes.string.isRequired,
      label: PropTypes.string.isRequired,
      render: PropTypes.func.isRequired,
      width: PropTypes.string,
      align: PropTypes.oneOf(['left', 'right', 'center'])
    })
  ).isRequired,
  /** Valores de una fila nueva (objeto o función que lo devuelve). */
  newRow: PropTypes.oneOfType([PropTypes.object, PropTypes.func]).isRequired,
  addLabel: PropTypes.string,
  rowLabel: PropTypes.string,
  /** Sin permiso para agregar o quitar, se pasa false y el botón no aparece. */
  canAdd: PropTypes.bool,
  canRemove: PropTypes.bool,
  min: PropTypes.number,
  minMessage: PropTypes.string,
  max: PropTypes.number,
  emptyText: PropTypes.node,
  /** Debajo de las filas: totales, una nota. */
  footer: PropTypes.node
};
