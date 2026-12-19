// Árbol de permisos por grupo y página, para asignar a perfiles o usuarios. `renderOrigin` permite
// decir de dónde sale cada permiso (DEC-026: del perfil, quitado o propio).
import PropTypes from 'prop-types';
import { Box, Checkbox, Divider, FormControlLabel, Stack, Typography } from '@mui/material';

export default function PermissionsTree({ groups, selected, onChange, renderOrigin, disabled = false }) {
  const togglePage = (permissions, checked) => {
    const next = new Set(selected);
    permissions.forEach((p) => (checked ? next.add(p.perId) : next.delete(p.perId)));
    onChange(next);
  };
  const toggleOne = (perId, checked) => {
    const next = new Set(selected);
    if (checked) next.add(perId);
    else next.delete(perId);
    onChange(next);
  };

  return (
    <Stack spacing={3}>
      {groups.map((group) => (
        <Box key={group.pagId ?? group.name}>
          <Typography variant="overline" color="secondary.main" sx={{ fontWeight: 700 }}>
            {group.name}
          </Typography>
          <Divider sx={{ mb: 1 }} />
          <Stack spacing={2}>
            {group.pages.map((page) => {
              const checkedCount = page.permissions.filter((p) => selected.has(p.perId)).length;
              return (
                <Box key={page.pagId ?? page.name}>
                  <FormControlLabel
                    label={<Typography variant="subtitle1">{page.name}</Typography>}
                    control={
                      <Checkbox
                        checked={checkedCount === page.permissions.length}
                        indeterminate={checkedCount > 0 && checkedCount < page.permissions.length}
                        onChange={(e) => togglePage(page.permissions, e.target.checked)}
                        disabled={disabled}
                      />
                    }
                  />
                  <Box sx={{ pl: 4, display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
                    {page.permissions.map((perm) => (
                      <Stack key={perm.perId} direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                        <FormControlLabel
                          label={perm.name}
                          control={
                            <Checkbox
                              size="small"
                              checked={selected.has(perm.perId)}
                              onChange={(e) => toggleOne(perm.perId, e.target.checked)}
                              disabled={disabled}
                            />
                          }
                        />
                        {renderOrigin?.(perm, selected.has(perm.perId))}
                      </Stack>
                    ))}
                  </Box>
                </Box>
              );
            })}
          </Stack>
        </Box>
      ))}
    </Stack>
  );
}

PermissionsTree.propTypes = {
  groups: PropTypes.array.isRequired,
  selected: PropTypes.instanceOf(Set).isRequired,
  onChange: PropTypes.func.isRequired,
  renderOrigin: PropTypes.func,
  disabled: PropTypes.bool
};
