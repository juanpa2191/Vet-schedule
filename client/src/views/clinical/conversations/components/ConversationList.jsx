// Listado de conversaciones (ADR-0023, decisión 9): pestañas con su conteo (abiertas, sin leer, sin
// identificar, asignadas a mí, cerradas), búsqueda por nombre o número y la conversación más reciente
// primero. Muestra quién es, la vista previa del último mensaje, la hora y cuántos sin leer.
import PropTypes from 'prop-types';
import { Badge, Box, Button, Chip, List, ListItemAvatar, ListItemButton, ListItemText, Stack, Tab, Tabs, Typography } from '@mui/material';
import SearchInput from 'ui-component/forms/SearchInput';
import UserAvatar from 'ui-component/display/UserAvatar';
import { CONVERSATION_TABS, conversationTitle, messageTime, TAB_EMPTY } from '../conversationsTerms';

function ConversationItem({ conversation, selected, onSelect }) {
  const title = conversationTitle(conversation);
  return (
    <ListItemButton
      selected={selected}
      onClick={() => onSelect(conversation.cnvId)}
      aria-current={selected ? 'true' : undefined}
      sx={{ borderRadius: 1, alignItems: 'flex-start', minHeight: 64, px: 1 }}
      data-testid="conversation-item"
    >
      <ListItemAvatar sx={{ minWidth: 48, mt: 0.5 }}>
        <Badge color="error" badgeContent={conversation.unread} max={99} overlap="circular">
          <UserAvatar name={title} />
        </Badge>
      </ListItemAvatar>
      <ListItemText
        disableTypography
        primary={
          <Stack direction="row" spacing={1} sx={{ alignItems: 'baseline' }}>
            <Typography variant="subtitle1" noWrap sx={{ flex: 1, minWidth: 0, fontWeight: conversation.unread ? 700 : 500 }}>
              {title}
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ flexShrink: 0 }}>
              {messageTime(conversation.lastMessageAt)}
            </Typography>
          </Stack>
        }
        secondary={
          <Stack spacing={0.5}>
            <Typography variant="body2" color="text.secondary" noWrap>
              {conversation.lastPreview || conversation.contact}
            </Typography>
            <Stack direction="row" spacing={0.5} useFlexGap sx={{ flexWrap: 'wrap' }}>
              {conversation.unread > 0 && <Chip size="small" color="error" label={`${conversation.unread} sin leer`} />}
              {!conversation.ownId && <Chip size="small" color="warning" variant="outlined" label="Sin identificar" />}
              {conversation.petName && <Chip size="small" variant="outlined" label={conversation.petName} />}
              {conversation.state === 'CLOSED' && <Chip size="small" label="Cerrada" />}
            </Stack>
          </Stack>
        }
      />
    </ListItemButton>
  );
}

ConversationItem.propTypes = { conversation: PropTypes.object.isRequired, selected: PropTypes.bool, onSelect: PropTypes.func.isRequired };

export default function ConversationList({ data, tab, onTab, search, onSearch, selectedId, onSelect, onMore, loading }) {
  const results = data?.results ?? [];
  const counts = data?.counts ?? {};
  const emptyText = search ? 'No hay conversaciones con esa búsqueda.' : TAB_EMPTY[tab];
  return (
    <Stack spacing={1.5} component="section" aria-label="Conversaciones" sx={{ minWidth: 0 }}>
      <Tabs
        value={tab}
        onChange={(_event, value) => onTab(value)}
        variant="scrollable"
        allowScrollButtonsMobile
        aria-label="Filtrar conversaciones"
      >
        {CONVERSATION_TABS.map((item) => (
          <Tab key={item.value} value={item.value} label={`${item.label} (${counts[item.value] ?? 0})`} sx={{ minHeight: 44 }} />
        ))}
      </Tabs>
      <SearchInput value={search} onSearch={onSearch} label="Buscar" placeholder="Nombre o número" />
      {results.length === 0 ? (
        <Typography variant="body2" color="text.secondary" sx={{ py: 3, textAlign: 'center' }}>
          {loading ? 'Cargando…' : emptyText}
        </Typography>
      ) : (
        <List disablePadding sx={{ opacity: loading ? 0.6 : 1 }}>
          {results.map((conversation) => (
            <ConversationItem
              key={conversation.cnvId}
              conversation={conversation}
              selected={conversation.cnvId === selectedId}
              onSelect={onSelect}
            />
          ))}
        </List>
      )}
      {data && data.total > results.length && (
        <Box sx={{ textAlign: 'center' }}>
          <Button onClick={onMore} disabled={loading} sx={{ minHeight: 44 }}>
            Ver más
          </Button>
        </Box>
      )}
    </Stack>
  );
}

ConversationList.propTypes = {
  data: PropTypes.object,
  tab: PropTypes.string.isRequired,
  onTab: PropTypes.func.isRequired,
  search: PropTypes.string,
  onSearch: PropTypes.func.isRequired,
  selectedId: PropTypes.string,
  onSelect: PropTypes.func.isRequired,
  onMore: PropTypes.func.isRequired,
  loading: PropTypes.bool
};
