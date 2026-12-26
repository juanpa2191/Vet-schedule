// Asignar una conversación a alguien del equipo (ADR-0023, decisión 9). Es opcional: cualquiera con
// permiso contesta cualquier conversación. Vacío quita la asignación.
import PropTypes from 'prop-types';
import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { assignConversationAPI, getAssigneesSelectAPI } from 'api/requests/conversationsApi';
import BaseDialog from 'ui-component/extended/BaseDialog';
import SearchSelect from 'ui-component/forms/SearchSelect';
import { apiErrorMessage, showError, showSuccess } from 'services/ToastService';

const AssignDialog = forwardRef(function AssignDialog({ onSaved }, ref) {
  const methods = useForm({ defaultValues: { useId: null } });
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [users, setUsers] = useState([]);
  const cnvId = useRef(null);

  useImperativeHandle(ref, () => ({
    async open(conversation) {
      cnvId.current = conversation.cnvId;
      methods.reset({ useId: conversation.assignedUseId ?? null });
      setOpen(true);
      setLoading(true);
      try {
        const { data } = await getAssigneesSelectAPI();
        setUsers(data);
      } catch (err) {
        showError(apiErrorMessage(err, 'No se pudo cargar el equipo.'));
      } finally {
        setLoading(false);
      }
    }
  }));

  const submit = methods.handleSubmit(async (values) => {
    setSaving(true);
    try {
      const { data } = await assignConversationAPI(cnvId.current, values.useId || null);
      showSuccess(data.message);
      setOpen(false);
      onSaved();
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo asignar la conversación.'));
    } finally {
      setSaving(false);
    }
  });

  return (
    <BaseDialog
      open={open}
      title="Asignar la conversación"
      onClose={() => setOpen(false)}
      onSubmit={submit}
      loading={loading}
      saving={saving}
    >
      <FormProvider {...methods}>
        <SearchSelect
          name="useId"
          label="Responsable"
          options={users}
          placeholder="Sin asignar"
          helperText="Déjalo vacío para quitar la asignación."
        />
      </FormProvider>
    </BaseDialog>
  );
});

AssignDialog.propTypes = { onSaved: PropTypes.func.isRequired };

export default AssignDialog;
