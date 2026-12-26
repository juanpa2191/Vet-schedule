// Conversación abierta (ADR-0023, decisión 9): encabezado con el contacto, el propietario y la mascota
// (enlaces a sus fichas), asignación y estado; los mensajes y la caja de respuesta. Se actualiza cada 10
// segundos y al volver a la pestaña. En el celular ocupa la pantalla y tiene "Volver" a la lista.
import PropTypes from 'prop-types';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { Alert, Box, Button, Chip, IconButton, Link, Stack, Typography } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { closeConversationAPI, getConversationAPI, reopenConversationAPI, retryMessageAPI } from 'api/requests/conversationsApi';
import useCanDo from 'hooks/useCanDo';
import usePolling from 'hooks/usePolling';
import ErrorState from 'ui-component/display/ErrorState';
import Spinner from 'ui-component/display/Spinner';
import { apiErrorMessage, showError, showSuccess } from 'services/ToastService';
import { CONVERSATION_REFRESH_MS, conversationTitle, notifyUnreadChanged } from '../conversationsTerms';
import AssignDialog from './AssignDialog';
import LinkDialog from './LinkDialog';
import MessageBubble from './MessageBubble';
import ReplyBox from './ReplyBox';

export default function ConversationPanel({ cnvId, connected, onBack, onChanged }) {
  const canDo = useCanDo();
  const [conversation, setConversation] = useState(null);
  const [error, setError] = useState(null);
  const [stale, setStale] = useState(false);
  const [busy, setBusy] = useState(false);
  const [retrying, setRetrying] = useState(null);
  const loadedId = useRef(null);
  const messagesEnd = useRef(null);
  const linkDialog = useRef(null);
  const assignDialog = useRef(null);
  const lastCount = useRef(0);

  const load = useCallback(async () => {
    try {
      const { data } = await getConversationAPI(cnvId);
      const firstLoad = loadedId.current !== cnvId;
      loadedId.current = cnvId;
      setConversation(data);
      setError(null);
      setStale(false);
      if (firstLoad) notifyUnreadChanged();
    } catch (err) {
      if (loadedId.current === cnvId) setStale(true);
      else setError(apiErrorMessage(err, 'No se pudo cargar la conversación.'));
    }
  }, [cnvId]);

  useEffect(() => {
    loadedId.current = null;
    lastCount.current = 0;
    setConversation(null);
    setError(null);
    setStale(false);
    load();
  }, [load]);

  usePolling(load, CONVERSATION_REFRESH_MS);

  // Al llegar mensajes nuevos, la vista baja al último.
  const count = conversation?.messages.length ?? 0;
  useEffect(() => {
    if (count > lastCount.current) messagesEnd.current?.scrollIntoView?.({ block: 'end' });
    lastCount.current = count;
  }, [count]);

  const refresh = () => {
    load();
    onChanged();
  };

  const changeState = async (call, fallback) => {
    setBusy(true);
    try {
      const { data } = await call(cnvId);
      showSuccess(data.message);
    } catch (err) {
      showError(apiErrorMessage(err, fallback));
    } finally {
      setBusy(false);
    }
    refresh();
  };

  const retry = async (message) => {
    setRetrying(message.cmsId);
    try {
      const { data } = await retryMessageAPI(message.cmsId);
      if (data.state === 'FAILED') showError(data.error ? `${data.message} ${data.error}` : data.message);
      else showSuccess(data.message);
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo reintentar el mensaje.'));
    } finally {
      setRetrying(null);
    }
    refresh();
  };

  const back = (
    <IconButton onClick={onBack} aria-label="Volver a las conversaciones" sx={{ display: { md: 'none' }, width: 44, height: 44 }}>
      <ArrowBackIcon />
    </IconButton>
  );

  if (error) {
    return (
      <Box>
        {back}
        <ErrorState message={error} onRetry={load} />
      </Box>
    );
  }
  if (!conversation) return <Spinner center />;

  const canManage = canDo('clinical.conversations.manage');
  const canReply = canDo('clinical.conversations.reply');
  const closed = conversation.state === 'CLOSED';
  const title = conversationTitle(conversation);

  return (
    <Stack component="section" aria-label={`Conversación con ${title}`} sx={{ minWidth: 0 }}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
        {back}
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="h4" component="h3" noWrap>
            {title}
          </Typography>
          <Typography variant="body2" color="text.secondary" noWrap>
            {[conversation.contactName && conversation.contactName !== title ? conversation.contactName : null, conversation.contact]
              .filter(Boolean)
              .join(' · ')}
          </Typography>
        </Box>
        {closed && <Chip size="small" label="Cerrada" />}
      </Stack>

      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', alignItems: 'center', mt: 1.5 }}>
        {conversation.ownId ? (
          <Typography variant="body2">
            Propietario:{' '}
            {canDo('clinical.owners.view') ? (
              <Link component={RouterLink} to={`/clinical/owners?ownId=${conversation.ownId}`}>
                {conversation.ownerName}
              </Link>
            ) : (
              conversation.ownerName
            )}
          </Typography>
        ) : (
          <Chip size="small" color="warning" variant="outlined" label="Sin identificar" />
        )}
        {conversation.petId && (
          <Typography variant="body2">
            Mascota:{' '}
            {canDo('clinical.pets.view') ? (
              <Link component={RouterLink} to={`/clinical/pets?petId=${conversation.petId}`}>
                {conversation.petName}
              </Link>
            ) : (
              conversation.petName
            )}
          </Typography>
        )}
        <Typography variant="body2" color="text.secondary">
          {conversation.assignedName ? `Asignada a ${conversation.assignedName}` : 'Sin asignar'}
        </Typography>
      </Stack>

      {canManage && (
        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', mt: 1.5 }}>
          <Button size="small" variant="outlined" onClick={() => linkDialog.current.open(conversation)} sx={{ minHeight: 44 }}>
            Ligar
          </Button>
          <Button size="small" variant="outlined" onClick={() => assignDialog.current.open(conversation)} sx={{ minHeight: 44 }}>
            Asignar
          </Button>
          {closed ? (
            <Button
              size="small"
              variant="outlined"
              disabled={busy}
              onClick={() => changeState(reopenConversationAPI, 'No se pudo reabrir la conversación.')}
              sx={{ minHeight: 44 }}
            >
              Reabrir
            </Button>
          ) : (
            <Button
              size="small"
              variant="outlined"
              disabled={busy}
              onClick={() => changeState(closeConversationAPI, 'No se pudo cerrar la conversación.')}
              sx={{ minHeight: 44 }}
            >
              Cerrar
            </Button>
          )}
        </Stack>
      )}

      {stale && (
        <Alert severity="warning" sx={{ mt: 1.5 }}>
          No se pudo actualizar la conversación. Se vuelve a intentar en 10 segundos.
        </Alert>
      )}

      <Box
        sx={{
          mt: 2,
          p: 1.5,
          borderRadius: 2,
          bgcolor: 'grey.50',
          border: 1,
          borderColor: 'divider',
          overflowY: 'auto',
          height: { xs: 'calc(100dvh - 380px)', md: 480 },
          minHeight: 240
        }}
      >
        {conversation.messages.length === 0 ? (
          <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center', py: 4 }}>
            Todavía no hay mensajes.
          </Typography>
        ) : (
          <Stack component="ul" spacing={1.25} sx={{ p: 0, m: 0 }} aria-label="Mensajes">
            {conversation.messages.map((message) => (
              <MessageBubble
                key={message.cmsId}
                message={message}
                canRetry={canReply}
                onRetry={retry}
                retrying={retrying === message.cmsId}
              />
            ))}
          </Stack>
        )}
        <div ref={messagesEnd} />
      </Box>

      {canReply && (
        <ReplyBox
          cnvId={cnvId}
          windowOpen={conversation.windowOpen}
          resumeTemplate={conversation.resumeTemplate}
          connected={connected}
          onSent={refresh}
        />
      )}

      <LinkDialog ref={linkDialog} onSaved={refresh} />
      <AssignDialog ref={assignDialog} onSaved={refresh} />
    </Stack>
  );
}

ConversationPanel.propTypes = {
  cnvId: PropTypes.string.isRequired,
  connected: PropTypes.bool,
  onBack: PropTypes.func.isRequired,
  onChanged: PropTypes.func.isRequired
};
