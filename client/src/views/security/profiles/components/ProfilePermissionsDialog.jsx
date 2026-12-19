// Permisos de un perfil (ADR-0003): reemplaza el conjunto; el servidor audita cada cambio.
import PropTypes from 'prop-types';
import { forwardRef, useImperativeHandle, useState } from 'react';
import { getProfilePermissionsAPI, saveProfilePermissionsAPI } from 'api/requests/permissionsApi';
import BaseDialog from 'ui-component/extended/BaseDialog';
import PermissionsTree from 'ui-component/extended/PermissionsTree';
import { collectPermissionIds } from 'ui-component/extended/permissionUtils';
import { apiErrorMessage, showError, showSuccess } from 'services/ToastService';

const ProfilePermissionsDialog = forwardRef(function ProfilePermissionsDialog({ onSaved }, ref) {
  const [state, setState] = useState({ open: false, loading: false, saving: false, profile: null, selected: new Set() });

  useImperativeHandle(ref, () => ({
    async open(item) {
      setState({
        open: true,
        loading: true,
        saving: false,
        profile: { proId: item.proId, name: item.name, groups: [] },
        selected: new Set()
      });
      try {
        const { data } = await getProfilePermissionsAPI(item.proId);
        const selected = collectPermissionIds(data.groups, (perm) => perm.assigned);
        setState((s) => ({ ...s, loading: false, profile: data, selected }));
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
      const { data } = await saveProfilePermissionsAPI(state.profile.proId, [...state.selected]);
      showSuccess(data.message);
      setState((s) => ({ ...s, open: false, saving: false }));
      onSaved?.();
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudieron guardar los permisos.'));
      setState((s) => ({ ...s, saving: false }));
    }
  };

  return (
    <BaseDialog
      open={state.open}
      title={`Permisos del perfil ${state.profile?.name ?? ''}`}
      onClose={() => setState((s) => ({ ...s, open: false }))}
      onSubmit={onSubmit}
      loading={state.loading}
      saving={state.saving}
      maxWidth="md"
      fullScreenOnMobile
    >
      {state.profile && (
        <PermissionsTree
          groups={state.profile.groups}
          selected={state.selected}
          onChange={(selected) => setState((s) => ({ ...s, selected }))}
          disabled={state.saving}
        />
      )}
    </BaseDialog>
  );
});

ProfilePermissionsDialog.propTypes = { onSaved: PropTypes.func };

export default ProfilePermissionsDialog;
