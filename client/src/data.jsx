import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { api } from './api.js';
import { useAuth } from './auth.jsx';

const DataContext = createContext(null);

// Things many pages need: the lists for menus, which ads I saved, the unread counters,
// and the live connection that delivers chat messages instantly.
export function DataProvider({ children }) {
  const { user } = useAuth();
  // Menus and forms need these lists; show the last copy at once, then refresh it.
  const [meta, setMeta] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('meta') || 'null');
    } catch {
      return null;
    }
  });
  const [favIds, setFavIds] = useState(() => new Set());
  const [unreadChats, setUnreadChats] = useState(0);
  const [unreadNotifs, setUnreadNotifs] = useState(0);
  const [socket, setSocket] = useState(null);
  const [live, setLive] = useState(false);
  const [toast, setToast] = useState(null);
  const userId = user?.id;
  const timer = useRef(null);

  useEffect(() => {
    api
      .get('/meta')
      .then((m) => {
        setMeta(m);
        try {
          localStorage.setItem('meta', JSON.stringify(m));
        } catch {
          // storage full or blocked: fine, it is only a cache
        }
      })
      .catch(() => {});
  }, []);

  const refreshCounts = useCallback(async () => {
    if (!userId || document.visibilityState === 'hidden') return;
    const [c, n] = await Promise.all([
      api.get('/chats/unread-count').catch(() => null),
      api.get('/notifications/unread-count').catch(() => null),
    ]);
    if (c) setUnreadChats(c.count);
    if (n) setUnreadNotifs(n.count);
  }, [userId]);
  const refreshRef = useRef(refreshCounts);
  refreshRef.current = refreshCounts;

  useEffect(() => {
    clearInterval(timer.current);
    if (!userId) {
      setFavIds(new Set());
      setUnreadChats(0);
      setUnreadNotifs(0);
      return undefined;
    }
    api.get('/favorites/ids').then((d) => setFavIds(new Set(d.ids))).catch(() => {});
    refreshCounts();
    timer.current = setInterval(refreshCounts, 30000);
    return () => clearInterval(timer.current);
  }, [userId, refreshCounts]);

  // One live connection per logged-in user. If it cannot connect, pages fall back to polling.
  useEffect(() => {
    if (!userId) return undefined;
    // Visitors who are not logged in never download the live-chat library.
    let s = null;
    let cancelled = false;
    import('socket.io-client').then(({ io }) => {
      if (cancelled) return;
      s = io({ path: '/api/socket.io', withCredentials: true });
      s.on('connect', () => setLive(true));
      s.on('disconnect', () => setLive(false));
      s.on('message', ({ conversationId, senderName, message }) => {
        refreshRef.current();
        if (String(message.sender) === String(userId)) return;
        // A small pop-up, unless that chat is already open on screen.
        if (window.location.pathname !== `/chats/${conversationId}`) {
          const text = {
            image: '📷 Photo',
            offer: `Offer: Rs. ${message.offerAmount}`,
            'phone-request': '📞 Asked for your phone number',
            'phone-shared': '📞 Shared their phone number',
            'phone-declined': 'Prefers to keep chatting here',
          }[message.type] ?? message.text;
          setToast({ id: message._id, title: senderName || 'New message', text, link: `/chats/${conversationId}` });
        }
      });
      setSocket(s);
    });
    return () => {
      cancelled = true;
      s?.close();
      setSocket(null);
      setLive(false);
    };
  }, [userId]);

  // Unread chats in the browser tab title, e.g. "(2) Eselling".
  useEffect(() => {
    const base = document.title.replace(/^\(\d+\)\s*/, '');
    document.title = unreadChats > 0 ? `(${unreadChats}) ${base}` : base;
  }, [unreadChats]);

  // Add or remove a favorite; the heart changes at once and goes back if the server refuses.
  const toggleFavorite = useCallback(
    async (id) => {
      const had = favIds.has(id);
      setFavIds((prev) => {
        const next = new Set(prev);
        if (had) next.delete(id);
        else next.add(id);
        return next;
      });
      try {
        if (had) await api.del(`/favorites/${id}`);
        else await api.post(`/favorites/${id}`);
      } catch {
        setFavIds((prev) => {
          const next = new Set(prev);
          if (had) next.add(id);
          else next.delete(id);
          return next;
        });
      }
    },
    [favIds]
  );

  const value = {
    meta,
    favIds,
    toggleFavorite,
    unreadChats,
    unreadNotifs,
    refreshCounts,
    setUnreadNotifs,
    socket,
    live,
    toast,
    setToast,
  };
  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export const useData = () => useContext(DataContext);
