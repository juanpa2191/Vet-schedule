// Colección de filas cortas dentro de un registro (FRONTEND_STANDARD, "Colecciones"; DESIGN_SYSTEM):
// teléfonos de un cliente, ítems de una factura, líneas de una compra. Las filas viven en el formulario
// del padre (useFieldArray) y se guardan con él, en la misma petición; el servidor sincroniza por diferencia.
// Móvil primero (DEC-040): en el teléfono cada fila es una tarjeta con sus campos en una rejilla de 12
// (cada columna dice cuántas ocupa con `xs`); desde md, una tabla con encabezado y las etiquetas de los
// campos ocultas a la vista (siguen para el lector de pantalla). Cada columna dibuja su campo con los de
// forms/ (`render: ({ name, label, index }) => …`).
//
// El arreglo lo maneja la lista, salvo que el padre necesite agregar o cambiar filas por su cuenta (un
// lector de códigos que suma a una fila existente): entonces pasa su propio `useFieldArray` en
// `fieldArray`. Dos useFieldArray sobre el mismo nombre no se pueden usar a la vez.
import PropTypes from 'prop-types';
import { get, useFieldArray, useFormContext, useFormState } from 'react-hook-form';
import { Box, Button, IconButton, Stack, Tooltip, Typography } from '@mui/material';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import EditIcon from '@mui/icons-material/EditOutlined';
import FormSection from './FormSection';

const REMOVE_COLUMN = '48px';
// Oculto a la vista, no al lector de pantalla.
const VISUALLY_HIDDEN = {
  position: 'absolute',
  width: '1px',
  height: '1px',
  padding: 0,
  margin: '-1px',
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  whiteSpace: 'nowrap',
  border: 0
};

function EditableListContent({
  name,
  title,
  columns,
  fieldArray,
  keyName = 'id',
  onAdd,
  addLabel,
  rowLabel,
  renderRowTitle,
  renderDetail,
  isHighlighted,
  canRemove,
  onEdit,
  rowButtons = false,
  min,
  emptyText,
  footer,
  dense = false
}) {
  const { control } = useFormContext();
  const { errors } = useFormState({ control, name });
  const listError = get(errors, name);
  const listMessage = listError?.root?.message ?? listError?.message;
  const { fields, remove } = fieldArray;
  const template = [
    ...columns.map((column) => column.width ?? 'minmax(0, 1fr)'),
    ...(onEdit ? [REMOVE_COLUMN] : []),
    ...(canRemove ? [REMOVE_COLUMN] : [])
  ].join(' ');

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
              gap: dense ? 1 : 1.5,
              px: dense ? 0.5 : 1,
              pb: 1,
              borderBottom: 1,
              borderColor: 'divider'
            }}
          >
            {columns.map((column) => (
              <Typography
                key={column.name}
                variant={dense ? 'caption' : 'subtitle2'}
                color="text.secondary"
                sx={{ textAlign: column.align ?? 'left', fontWeight: 600, lineHeight: 1.3 }}
              >
                {column.label}
              </Typography>
            ))}
          </Box>
          {fields.map((field, index) => {
            const label = typeof rowLabel === 'function' ? rowLabel(field, index) : `${rowLabel} ${index + 1}`;
            const removeLabel = typeof rowLabel === 'function' ? `Quitar ${label}` : `Quitar ${label.toLowerCase()}`;
            const editLabel = `Editar ${label}`;
            const highlighted = Boolean(isHighlighted?.(field, index));
            return (
              <Box
                key={field[keyName]}
                role="group"
                aria-label={label}
                sx={(theme) => ({
                  position: 'relative',
                  display: 'grid',
                  gridTemplateColumns: 'repeat(12, minmax(0, 1fr))',
                  gap: 1.5,
                  p: 1.5,
                  mb: 1.5,
                  border: highlighted ? 2 : 1,
                  borderColor: highlighted ? 'primary.main' : 'divider',
                  borderRadius: 2,
                  transition: 'border-color .3s, background-color .3s',
                  [theme.breakpoints.up('md')]: {
                    gridTemplateColumns: template,
                    alignItems: 'start',
                    p: 1,
                    mb: 0,
                    border: 0,
                    borderBottom: 1,
                    borderColor: 'divider',
                    borderRadius: 0,
                    bgcolor: highlighted ? 'action.selected' : 'transparent',
                    // La etiqueta ya está en el encabezado: se oculta a la vista, no al lector de pantalla.
                    '& .MuiInputLabel-root, & .MuiFormLabel-root': VISUALLY_HIDDEN,
                    '& fieldset > legend': { display: 'none' },
                    // Sin la leyenda, el borde del campo sube 5 px: el "+" (WithCreateButton) sube igual.
                    '& .field-create-button': { mt: '-5px' },
                    // Filas compactas: todo en una línea con campos más bajos.
                    ...(dense && {
                      gap: 1,
                      py: 0.75,
                      px: 0.5,
                      '& .MuiInputBase-input': { py: '5px', fontSize: '0.8125rem' },
                      '& .MuiPickersInputBase-sectionsContainer': { py: '5px', fontSize: '0.8125rem' },
                      '& .MuiAutocomplete-root .MuiAutocomplete-inputRoot.MuiInputBase-sizeSmall': { py: '2.5px' },
                      '& .field-create-button > button': { height: 34, '&::after': { inset: '-6px 0' } },
                      '& .MuiFormHelperText-root': { mx: 0.5, lineHeight: 1.3 }
                    })
                  }
                })}
              >
                <Box sx={{ display: { md: 'none' }, gridColumn: '1 / -1', pr: canRemove && !rowButtons ? 5 : 0, minWidth: 0 }}>
                  {renderRowTitle ? renderRowTitle({ field, index }) : <Typography variant="subtitle2">{label}</Typography>}
                </Box>
                {columns.map((column) => (
                  <Box
                    key={column.name}
                    sx={{
                      minWidth: 0,
                      gridColumn: { xs: `span ${column.xs ?? 12}`, md: 'auto' },
                      display: column.hideOnMobile ? { xs: 'none', md: 'block' } : 'block',
                      textAlign: column.align ?? 'left'
                    }}
                  >
                    {column.render({ name: `${name}.${index}.${column.name}`, label: column.label, index })}
                  </Box>
                ))}
                {rowButtons && (onEdit || canRemove) && (
                  <Stack
                    direction="row"
                    spacing={1}
                    sx={{ display: { md: 'none' }, gridColumn: '1 / -1', '& > .MuiButton-root': { flex: 1 } }}
                  >
                    {onEdit && (
                      <Button variant="outlined" startIcon={<EditIcon />} aria-label={editLabel} onClick={() => onEdit(field, index)}>
                        Editar
                      </Button>
                    )}
                    {canRemove && (
                      <Button
                        variant="outlined"
                        color="error"
                        startIcon={<DeleteOutlineIcon />}
                        aria-label={`Eliminar ${label}`}
                        disabled={fields.length <= min}
                        onClick={() => remove(index)}
                      >
                        Eliminar
                      </Button>
                    )}
                  </Stack>
                )}
                {onEdit && (
                  <Box sx={{ display: rowButtons ? { xs: 'none', md: 'block' } : 'block', pt: { md: 0.25 } }}>
                    <Tooltip title={editLabel}>
                      <IconButton
                        aria-label={editLabel}
                        color="primary"
                        onClick={() => onEdit(field, index)}
                        sx={{ width: 44, height: 44 }}
                      >
                        <EditIcon />
                      </IconButton>
                    </Tooltip>
                  </Box>
                )}
                {canRemove && (
                  <Box
                    sx={{
                      display: rowButtons ? { xs: 'none', md: 'block' } : 'block',
                      position: { xs: 'absolute', md: 'static' },
                      top: 4,
                      right: 4,
                      pt: { md: 0.25 }
                    }}
                  >
                    <Tooltip title={removeLabel}>
                      <span>
                        <IconButton
                          aria-label={removeLabel}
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
                {renderDetail && (
                  <Box sx={{ gridColumn: '1 / -1', minWidth: 0, '&:empty': { display: 'none' } }}>{renderDetail({ index })}</Box>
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

/** La lista maneja su propio arreglo. */
function OwnedEditableList({ name, newRow, canAdd, min, minMessage, max, ...rest }) {
  const { control } = useFormContext();
  // react-hook-form no aplica minLength a un arreglo vacío: el vacío lo cubre required.
  const minText = minMessage ?? `Agrega al menos ${min}.`;
  const rules = min > 0 ? { required: minText, minLength: { value: min, message: minText } } : undefined;
  const fieldArray = useFieldArray({ control, name, rules });
  const full = max !== undefined && fieldArray.fields.length >= max;
  const onAdd = canAdd && !full && newRow ? () => fieldArray.append(typeof newRow === 'function' ? newRow() : { ...newRow }) : undefined;
  return <EditableListContent {...rest} name={name} min={min} fieldArray={fieldArray} onAdd={onAdd} />;
}

export default function EditableList({
  addLabel = 'Agregar',
  rowLabel = 'Fila',
  canAdd = true,
  canRemove = true,
  min = 0,
  emptyText = 'Todavía no hay filas.',
  fieldArray,
  ...rest
}) {
  const props = { ...rest, addLabel, rowLabel, canRemove, min, emptyText };
  if (fieldArray) return <EditableListContent {...props} fieldArray={fieldArray} />;
  return <OwnedEditableList {...props} canAdd={canAdd} />;
}

const columnsShape = PropTypes.arrayOf(
  PropTypes.shape({
    name: PropTypes.string.isRequired,
    label: PropTypes.string.isRequired,
    render: PropTypes.func.isRequired,
    /** Ancho en la tabla (CSS grid). Por defecto `minmax(0, 1fr)`. */
    width: PropTypes.string,
    align: PropTypes.oneOf(['left', 'right', 'center']),
    /** Columnas que ocupa en la tarjeta del teléfono, de 12. Por defecto 12. */
    xs: PropTypes.number,
    /** No se dibuja en la tarjeta del teléfono (ya va en el título de la fila). */
    hideOnMobile: PropTypes.bool
  })
);

EditableListContent.propTypes = {
  name: PropTypes.string.isRequired,
  title: PropTypes.node.isRequired,
  columns: columnsShape.isRequired,
  fieldArray: PropTypes.shape({ fields: PropTypes.array.isRequired, remove: PropTypes.func.isRequired }).isRequired,
  keyName: PropTypes.string,
  onAdd: PropTypes.func,
  addLabel: PropTypes.string,
  rowLabel: PropTypes.oneOfType([PropTypes.string, PropTypes.func]).isRequired,
  renderRowTitle: PropTypes.func,
  renderDetail: PropTypes.func,
  isHighlighted: PropTypes.func,
  canRemove: PropTypes.bool,
  onEdit: PropTypes.func,
  rowButtons: PropTypes.bool,
  min: PropTypes.number,
  emptyText: PropTypes.node,
  footer: PropTypes.node,
  dense: PropTypes.bool
};

OwnedEditableList.propTypes = {
  name: PropTypes.string.isRequired,
  newRow: PropTypes.oneOfType([PropTypes.object, PropTypes.func]),
  canAdd: PropTypes.bool,
  min: PropTypes.number,
  minMessage: PropTypes.string,
  max: PropTypes.number
};

EditableList.propTypes = {
  /** Ruta del arreglo en el formulario del padre ("phones", "items"). */
  name: PropTypes.string.isRequired,
  title: PropTypes.node.isRequired,
  /** Una por campo de la fila: `render` recibe el `name` completo (`items.0.amount`), la etiqueta y el índice. */
  columns: columnsShape.isRequired,
  /** Valores de una fila nueva (objeto o función que lo devuelve). Sin él no hay botón "Agregar". */
  newRow: PropTypes.oneOfType([PropTypes.object, PropTypes.func]),
  /** El `useFieldArray` del padre, cuando el padre también agrega o cambia filas. Sus reglas van en él. */
  fieldArray: PropTypes.shape({ fields: PropTypes.array.isRequired, remove: PropTypes.func.isRequired }),
  /** Nombre de la clave de React en `fields` (el `keyName` del useFieldArray del padre). */
  keyName: PropTypes.string,
  addLabel: PropTypes.string,
  /** Texto de la fila ("Teléfono" → "Teléfono 1"), o función `(field, index) => texto`. */
  rowLabel: PropTypes.oneOfType([PropTypes.string, PropTypes.func]),
  /** Título de la tarjeta en el teléfono, en lugar del texto de la fila. */
  renderRowTitle: PropTypes.func,
  /** Contenido debajo de la fila, a todo el ancho (`({ index }) => …`). */
  renderDetail: PropTypes.func,
  /** Fila resaltada (la última leída, por ejemplo). */
  isHighlighted: PropTypes.func,
  /** Sin permiso para agregar o quitar, se pasa false y el botón no aparece. */
  canAdd: PropTypes.bool,
  canRemove: PropTypes.bool,
  /** Botón para editar lo que representa la fila (`(field, index) => …`): el producto de una línea. */
  onEdit: PropTypes.func,
  /** En el teléfono, "Editar" y "Eliminar" como botones con texto debajo de los campos, en lugar del ícono. */
  rowButtons: PropTypes.bool,
  min: PropTypes.number,
  minMessage: PropTypes.string,
  max: PropTypes.number,
  emptyText: PropTypes.node,
  /** Debajo de las filas: totales, una nota. */
  footer: PropTypes.node,
  /** Desde md, filas y campos más bajos, para que muchas columnas quepan en una línea. */
  dense: PropTypes.bool
};
