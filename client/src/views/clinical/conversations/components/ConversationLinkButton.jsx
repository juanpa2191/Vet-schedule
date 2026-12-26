// "Ver conversación de WhatsApp" en las fichas del propietario y de la mascota (ADR-0023, decisión 4).
// Solo aparece con el permiso de ver la bandeja y si el servidor encuentra una conversación (la de la
// mascota o, si no hay, la de su propietario). Lleva a la bandeja con esa conversación abierta.
import PropTypes from 'prop-types';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@mui/material';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import { findConversationAPI } from 'api/requests/conversationsApi';
import useCanDo from 'hooks/useCanDo';

export default function ConversationLinkButton({ ownId, petId, sx }) {
  const canDo = useCanDo();
  const navigate = useNavigate();
  const allowed = canDo('clinical.conversations.view');
  const [cnvId, setCnvId] = useState(null);

  useEffect(() => {
    setCnvId(null);
    if (!allowed || (!ownId && !petId)) return undefined;
    let active = true;
    findConversationAPI(petId ? { petId } : { ownId })
      .then(({ data }) => active && setCnvId(data.cnvId ?? null))
      // Sin conversación o sin acceso, el botón simplemente no aparece.
      .catch(() => active && setCnvId(null));
    return () => {
      active = false;
    };
  }, [allowed, ownId, petId]);

  if (!cnvId) return null;
  return (
    <Button
      size="small"
      variant="outlined"
      startIcon={<WhatsAppIcon />}
      onClick={() => navigate(`/clinical/conversations?cnvId=${cnvId}`)}
      sx={{ minHeight: 44, alignSelf: 'flex-start', ...sx }}
    >
      Ver conversación de WhatsApp
    </Button>
  );
}

ConversationLinkButton.propTypes = { ownId: PropTypes.string, petId: PropTypes.string, sx: PropTypes.object };
