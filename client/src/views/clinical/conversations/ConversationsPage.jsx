// Bandeja de WhatsApp de la clínica (ADR-0023, decisión 9). Móvil primero (DEC-040): en el celular, la
// lista y la conversación son pantallas separadas (la conversación tiene "Volver"); desde tableta, una al
// lado de la otra. `?cnvId=` abre una conversación (llegada desde las fichas o un enlace). El listado se
// actualiza cada 30 segundos y la conversación abierta cada 10, y los dos al volver a la pestaña.
// Sin número conectado: estado vacío con el camino a Datos de la clínica; si quedaron conversaciones de
// antes, se ven, pero no se puede enviar.
import PropTypes from 'prop-types';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link as RouterLink, useSearchParams } from 'react-router-dom';
import { Alert, Box, Button, Grid, Typography } from '@mui/material';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import { getWhatsappAccountAPI, paginationConversationsAPI } from 'api/requests/conversationsApi';
import useCanDo from 'hooks/useCanDo';
import usePolling from 'hooks/usePolling';
import MainCard from 'ui-component/cards/MainCard';
import EmptyState from 'ui-component/display/EmptyState';
import ErrorState from 'ui-component/display/ErrorState';
import Spinner from 'ui-component/display/Spinner';
import { apiErrorMessage } from 'services/ToastService';
import ConversationList from './components/ConversationList';
import ConversationPanel from './components/ConversationPanel';
import SimulateDialog from './components/SimulateDialog';
import { LIST_REFRESH_MS, NO_ACCOUNT_TEXT, PAGE_SIZE } from './conversationsTerms';

function NoAccountState({ canConnect }) {
  return (
    <EmptyState
      icon={WhatsAppIcon}
      title={NO_ACCOUNT_TEXT}
      description="Cuando el Administrador conecte el número en Datos de la clínica, sección WhatsApp, aquí llegan los mensajes de los propietarios."
      action={
        canConnect ? (
          <Button component={RouterLink} to="/admin/clinicSettings" variant="contained" sx={{ minHeight: 44 }}>
            Ir a Datos de la clínica
          </Button>
        ) : null
      }
    />
  );
}

NoAccountState.propTypes = { canConnect: PropTypes.bool };

export default function ConversationsPage() {
  const canDo = useCanDo();
  const [params, setParams] = useSearchParams();
  const selectedId = params.get('cnvId');
  const [account, setAccount] = useState(null);
  const [accountError, setAccountError] = useState(null);
  const [tab, setTab] = useState('open');
  const [search, setSearch] = useState('');
  const [rows, setRows] = useState(PAGE_SIZE);
  const [list, setList] = useState(null);
  const [listError, setListError] = useState(null);
  const [stale, setStale] = useState(false);
  const [loading, setLoading] = useState(true);
  const requestId = useRef(0);
  const hasList = useRef(false);
  const simulateDialog = useRef(null);

  const loadAccount = useCallback(async () => {
    try {
      const { data } = await getWhatsappAccountAPI();
      setAccount(data);
      setAccountError(null);
    } catch (err) {
      setAccountError(apiErrorMessage(err, 'No se pudo cargar la cuenta de WhatsApp de la clínica.'));
    }
  }, []);

  const loadList = useCallback(async () => {
    const id = ++requestId.current;
    setLoading(true);
    try {
      const { data } = await paginationConversationsAPI({ tab, search: search || undefined, first: 0, rows });
      if (id !== requestId.current) return;
      hasList.current = true;
      setList(data);
      setListError(null);
      setStale(false);
    } catch (err) {
      if (id !== requestId.current) return;
      // Con datos en pantalla se conservan y se avisa; sin datos, el estado de error con "Reintentar".
      if (hasList.current) setStale(true);
      else setListError(apiErrorMessage(err, 'No se pudieron cargar las conversaciones.'));
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [tab, search, rows]);

  useEffect(() => {
    loadAccount();
  }, [loadAccount]);

  useEffect(() => {
    loadList();
  }, [loadList]);

  usePolling(loadList, LIST_REFRESH_MS);

  const changeTab = (value) => {
    setTab(value);
    setRows(PAGE_SIZE);
  };
  const changeSearch = (text) => {
    setSearch(text);
    setRows(PAGE_SIZE);
  };
  const select = (cnvId) => setParams(cnvId ? { cnvId } : {});

  const canSimulate = Boolean(
    account?.connected && account.simulated && account.simulationAllowed && canDo('clinical.conversations.reply')
  );
  const canConnect = canDo('clinical.conversations.settings');
  const connected = Boolean(account?.connected);
  const totalConversations = (list?.counts?.open ?? 0) + (list?.counts?.closed ?? 0);

  let content;
  if (accountError) content = <ErrorState message={accountError} onRetry={loadAccount} />;
  else if (!account || (!list && !listError)) content = <Spinner center />;
  else if (listError) content = <ErrorState message={listError} onRetry={loadList} />;
  else if (!connected && totalConversations === 0 && !search) content = <NoAccountState canConnect={canConnect} />;
  else {
    content = (
      <>
        {!connected && (
          <Alert severity="info" sx={{ mb: 2 }}>
            {NO_ACCOUNT_TEXT} Puedes leer las conversaciones guardadas, pero no enviar mensajes.
          </Alert>
        )}
        {stale && (
          <Alert severity="warning" sx={{ mb: 2 }}>
            No se pudo actualizar el listado. Se vuelve a intentar en 30 segundos.
          </Alert>
        )}
        <Grid container spacing={3}>
          <Grid size={{ xs: 12, md: 5, lg: 4 }} sx={{ display: { xs: selectedId ? 'none' : 'block', md: 'block' } }}>
            <ConversationList
              data={list}
              tab={tab}
              onTab={changeTab}
              search={search}
              onSearch={changeSearch}
              selectedId={selectedId}
              onSelect={select}
              onMore={() => setRows((value) => value + PAGE_SIZE)}
              loading={loading}
            />
          </Grid>
          <Grid size={{ xs: 12, md: 7, lg: 8 }} sx={{ display: { xs: selectedId ? 'block' : 'none', md: 'block' } }}>
            {selectedId ? (
              <ConversationPanel
                key={selectedId}
                cnvId={selectedId}
                connected={connected}
                onBack={() => select(null)}
                onChanged={loadList}
              />
            ) : (
              <Box sx={{ display: 'grid', placeItems: 'center', minHeight: 320 }}>
                <Typography color="text.secondary">Elige una conversación para ver los mensajes.</Typography>
              </Box>
            )}
          </Grid>
        </Grid>
      </>
    );
  }

  return (
    <MainCard
      hideTitleOnMobile
      icon={WhatsAppIcon}
      title="WhatsApp"
      description="Mensajes de los propietarios al número de la clínica. Se actualiza solo."
      actions={
        canSimulate ? (
          <Button variant="outlined" onClick={() => simulateDialog.current.open()} sx={{ minHeight: 44 }}>
            Simular mensaje del propietario
          </Button>
        ) : null
      }
    >
      {content}
      <SimulateDialog
        ref={simulateDialog}
        onSaved={(cnvId) => {
          loadList();
          if (cnvId) select(cnvId);
        }}
      />
    </MainCard>
  );
}
