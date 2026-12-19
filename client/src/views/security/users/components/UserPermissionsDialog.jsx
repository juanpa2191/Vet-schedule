// Permisos de un usuario (DEC-026): la pantalla trabaja con el conjunto deseado y el servidor lo
// traduce a excepciones que conceden o niegan. Cada permiso dice de dónde sale.
import { forwardRef, useImperativeHandle, useState } from 'react';
import { Alert, Chip } from '@mui/material';
import { getUserPermissionsAPI, saveUserPermissionsAPI } from 'api/requests/permissionsApi';
import BaseDialog from 'ui-component/extended/BaseDialog';
import PermissionsTree from 'ui-component/extended/PermissionsTree';
import { collectPermissionIds } from 'ui-component/extended/permissionUtils';
import { apiErrorMessage, showError, showSuccess } from 'services/ToastService';

const origin = (perm, checked) => {
  if (perm.fromProfile && checked) return <Chip size="small" label="Del perfil" variant="outlined" />;
  if (perm.fromProfile && !checked) return <Chip size="small" label="Quitado" color="warning" variant="outlined" />;
  if (!perm.fromProfile && checked) return <Chip size="small" label="Propio" color="info" variant="outlined" />;
  return null;
};

const UserPermissionsDialog = forwardRef(function UserPermissionsDialog(_props, ref) {
  const [state, setState] = useState({ open: false, loading: false, saving: false, data: null, selected: new Set() });

  useImperativeHandle(ref, () => ({
    async open(item) {
      setState({ open: true, loading: true, saving: false, data: { fullName: item.fullName, groups: [] }, selected: new Set() });
      try {
        const { data } = await getUserPermissionsAPI(item.useId);
        const selected = collectPermissionIds(data.groups, (perm) => perm.effective);
        setState((s) => ({ ...s, loading: false, data, selected }));
      } catch (err) {
        showError(apiErrorMessage(err, 'No se pudieron cargar los permisos.'));
        setState((s) => ({ ...s, open: false }));
      }
    }
  }));

  const onSubmit = async (event) => {
    event.preventDefault();
    setState((s) => ({ ...s, saving: true }));
    try {
      const { data } = await saveUserPermissionsAPI(state.data.useId, [...state.selected]);
      showSuccess(data.message);
      setState((s) => ({ ...s, open: false, saving: false }));
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudieron guardar los permisos.'));
      setState((s) => ({ ...s, saving: false }));
    }
  };

  return (
    <BaseDialog
      open={state.open}
      title={`Permisos de ${state.data?.fullName ?? ''}`}
      onClose={() => setState((s) => ({ ...s, open: false }))}
      onSubmit={onSubmit}
      loading={state.loading}
      saving={state.saving}
      maxWidth="md"
      fullScreenOnMobile
    >
      {state.data && (
        <>
          <Alert severity="info" sx={{ mb: 2 }}>
            Perfil: <strong>{state.data.profileName}</strong>. Lo que marques o quites aquí es una excepción solo para este usuario.
          </Alert>
          <PermissionsTree
            groups={state.data.groups}
            selected={state.selected}
            onChange={(selected) => setState((s) => ({ ...s, selected }))}
            renderOrigin={origin}
            disabled={state.saving}
          />
        </>
      )}
    </BaseDialog>
  );
});

export default UserPermissionsDialog;
