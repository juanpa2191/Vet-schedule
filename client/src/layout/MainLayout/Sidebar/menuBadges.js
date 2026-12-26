// Contadores del menú: una página (por su pag_url) puede mostrar un número junto a su ícono, por ejemplo
// las conversaciones de WhatsApp con mensajes sin leer (ADR-0023, decisión 9). Solo se pide el número de
// las páginas que el menú del usuario trae (el menú ya sale filtrado por permiso). Se actualiza cada
// `intervalMs`, al volver a la pestaña y cuando una pantalla avisa con `event`.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { getUnreadConversationsCountAPI } from 'api/requests/conversationsApi';
import usePolling from 'hooks/usePolling';
import { UNREAD_CHANGED_EVENT, UNREAD_REFRESH_MS } from 'views/clinical/conversations/conversationsTerms';

const MENU_BADGES = Object.freeze({
  '/clinical/conversations': {
    load: () => getUnreadConversationsCountAPI().then(({ data }) => data.count),
    describe: (count) => `${count} ${count === 1 ? 'conversación' : 'conversaciones'} sin leer`,
    event: UNREAD_CHANGED_EVENT,
    intervalMs: UNREAD_REFRESH_MS
  }
});

const BADGE_INTERVAL_MS = Math.min(...Object.values(MENU_BADGES).map((badge) => badge.intervalMs));

/** `{ [url]: { count, label } }` de las páginas del menú que tienen contador. */
export function useMenuBadges(menu) {
  const urls = useMemo(
    () =>
      menu
        .flatMap((group) => group.children ?? [])
        .map((item) => item.url)
        .filter((url) => url in MENU_BADGES),
    [menu]
  );
  const urlsKey = urls.join('|');
  const [counts, setCounts] = useState({});

  const load = useCallback(async () => {
    const list = urlsKey ? urlsKey.split('|') : [];
    const entries = await Promise.all(
      list.map((url) =>
        MENU_BADGES[url].load().then(
          (count) => [url, count],
          () => [url, null]
        )
      )
    );
    setCounts((current) => ({ ...current, ...Object.fromEntries(entries.filter(([, count]) => count !== null)) }));
  }, [urlsKey]);

  useEffect(() => {
    if (!urlsKey) return undefined;
    load();
    const events = [
      ...new Set(
        urlsKey
          .split('|')
          .map((url) => MENU_BADGES[url].event)
          .filter(Boolean)
      )
    ];
    events.forEach((name) => window.addEventListener(name, load));
    return () => events.forEach((name) => window.removeEventListener(name, load));
  }, [urlsKey, load]);

  usePolling(load, BADGE_INTERVAL_MS, { enabled: Boolean(urlsKey) });

  return useMemo(
    () =>
      Object.fromEntries(
        urls.filter((url) => counts[url]).map((url) => [url, { count: counts[url], label: MENU_BADGES[url].describe(counts[url]) }])
      ),
    [urls, counts]
  );
}
