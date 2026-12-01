import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, uploadImage } from '../api.js';
import { useAuth } from '../auth.jsx';
import { useData } from '../data.jsx';
import { useI18n } from '../i18n.jsx';
import { formatPrice, initials, timeAgo } from '../format.js';

function Avatar({ name, online }) {
  return (
    <span className="avatar">
      {initials(name)}
      {online && <span className="online-dot" title="Online" />}
    </span>
  );
}

function Inbox({ activeId }) {
  const { t } = useI18n();
  const { unreadChats, socket, live } = useData();
  const [items, setItems] = useState(null);

  const load = useCallback(() => api.get('/chats').then((d) => setItems(d.items)).catch(() => setItems((x) => x ?? [])), []);
  // reload when the page opens, when another chat is picked, and when the unread count changes
  useEffect(() => {
    load();
  }, [load, activeId, unreadChats]);

  // Live: new messages move the chat to the top; online dots follow people coming and going.
  useEffect(() => {
    if (!socket) return undefined;
    const onMessage = () => load();
    const onPresence = ({ userId, online }) =>
      setItems((list) => list?.map((c) => (String(c.other._id) === userId ? { ...c, other: { ...c.other, online } } : c)));
    socket.on('message', onMessage);
    socket.on('presence', onPresence);
    return () => {
      socket.off('message', onMessage);
      socket.off('presence', onPresence);
    };
  }, [socket, load]);

  // Backup when the live connection is down.
  useEffect(() => {
    if (live) return undefined;
    const timer = setInterval(() => document.visibilityState === 'visible' && load(), 10000);
    return () => clearInterval(timer);
  }, [load, live]);

  if (!items) return <p className="muted pad">{t('Loading...')}</p>;
  if (items.length === 0)
    return (
      <div className="empty pad">
        <p>{t('No chats yet.')}</p>
        <p className="muted small-text">{t('Open an ad and press "Chat with seller" to start.')}</p>
      </div>
    );

  return (
    <ul className="inbox">
      {items.map((c) => (
        <li key={c.id}>
          <Link to={`/chats/${c.id}`} className={`inbox-row ${c.id === activeId ? 'on' : ''}`}>
            {c.listing?.image ? (
              <span className="inbox-thumb">
                <img src={c.listing.image} alt="" />
                {c.other.online && <span className="online-dot" title="Online" />}
              </span>
            ) : (
              <Avatar name={c.other.name} online={c.other.online} />
            )}
            <span className="inbox-text">
              <span className="inbox-top">
                <strong>{c.other.name}</strong>
                {c.lastMessage?.at && <small className="muted">{timeAgo(c.lastMessage.at)}</small>}
              </span>
              <small className="muted">{c.listing?.title ?? t('Ad removed')}</small>
              <small className={c.unread ? 'unread-text' : 'muted'}>{c.lastMessage?.text ?? '...'}</small>
            </span>
            {c.unread > 0 && <span className="count">{c.unread}</span>}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function Conversation({ id }) {
  const { t } = useI18n();
  const { meta, refreshCounts, socket, live } = useData();
  const { user } = useAuth();
  const [info, setInfo] = useState(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [offering, setOffering] = useState(false);
  const [offer, setOffer] = useState('');
  const [error, setError] = useState('');
  const [typingUntil, setTypingUntil] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [, setTick] = useState(0);
  const endRef = useRef(null);
  const fileRef = useRef(null);
  const lastAt = useRef(null);
  const polling = useRef(false);
  const lastTypingSent = useRef(0);

  const addMessages = useCallback((incoming) => {
    if (!incoming.length) return;
    setMessages((prev) => {
      const seen = new Set(prev.map((m) => m._id));
      const fresh = incoming.filter((m) => !seen.has(m._id));
      return fresh.length ? [...prev, ...fresh].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt)) : prev;
    });
    const newest = incoming[incoming.length - 1].createdAt;
    if (!lastAt.current || new Date(newest) > new Date(lastAt.current)) lastAt.current = newest;
  }, []);

  // Fetching also marks the chat as read on the server (which sends "seen" to the other person).
  const fetchMessages = useCallback(async () => {
    if (polling.current) return;
    polling.current = true;
    try {
      const qs = lastAt.current ? `?after=${encodeURIComponent(lastAt.current)}` : '';
      const d = await api.get(`/chats/${id}/messages${qs}`);
      addMessages(d.items);
      if (d.items.length) refreshCounts();
    } catch {
      // a failed poll is simply tried again later
    } finally {
      polling.current = false;
    }
  }, [id, addMessages, refreshCounts]);

  useEffect(() => {
    setInfo(null);
    setMessages([]);
    setError('');
    lastAt.current = null;
    api.get(`/chats/${id}`).then(setInfo).catch((e) => setError(e.message));
    fetchMessages().then(refreshCounts);
  }, [id, fetchMessages, refreshCounts]);

  // Polling: fast when the live connection is down, slow as a safety net when it is up.
  useEffect(() => {
    const timer = setInterval(() => document.visibilityState === 'visible' && fetchMessages(), live ? 20000 : 3000);
    return () => clearInterval(timer);
  }, [fetchMessages, live]);

  // Catch up when the person comes back to the tab.
  useEffect(() => {
    const onVisible = () => document.visibilityState === 'visible' && fetchMessages();
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [fetchMessages]);

  useEffect(() => {
    if (!socket) return undefined;
    const onMessage = ({ conversationId, message }) => {
      if (conversationId !== id) return;
      addMessages([message]);
      if (String(message.sender) !== String(user.id)) {
        setTypingUntil(0);
        // marks it read, then the unread badge goes down
        if (document.visibilityState === 'visible') fetchMessages().then(refreshCounts);
      }
    };
    const onTyping = ({ conversationId }) => {
      if (conversationId === id) setTypingUntil(Date.now() + 3500);
    };
    const onRead = ({ conversationId, at }) => {
      if (conversationId === id) setInfo((i) => (i ? { ...i, otherReadAt: at } : i));
    };
    const onPresence = ({ userId, online }) =>
      setInfo((i) => (i && String(i.other._id) === userId ? { ...i, other: { ...i.other, online } } : i));
    socket.on('message', onMessage);
    socket.on('typing', onTyping);
    socket.on('read', onRead);
    socket.on('presence', onPresence);
    return () => {
      socket.off('message', onMessage);
      socket.off('typing', onTyping);
      socket.off('read', onRead);
      socket.off('presence', onPresence);
    };
  }, [socket, id, user.id, addMessages, fetchMessages, refreshCounts]);

  // Hide "typing..." once it runs out.
  useEffect(() => {
    if (!typingUntil) return undefined;
    const timer = setTimeout(() => setTick((n) => n + 1), typingUntil - Date.now() + 50);
    return () => clearTimeout(timer);
  }, [typingUntil]);
  const isTyping = typingUntil > Date.now();

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [messages.length, isTyping]);

  const send = async (body) => {
    setError('');
    try {
      const m = await api.post(`/chats/${id}/messages`, body);
      addMessages([m]);
      return true;
    } catch (e) {
      setError(e.message);
      return false;
    }
  };

  const onType = (value) => {
    setText(value);
    if (socket && value && Date.now() - lastTypingSent.current > 2000) {
      lastTypingSent.current = Date.now();
      socket.emit('typing', { conversationId: id });
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    const draft = text;
    setText('');
    if (!(await send({ type: 'text', text: draft }))) setText(draft);
  };

  const submitOffer = async (e) => {
    e.preventDefault();
    if (offer === '') return;
    if (await send({ type: 'offer', offerAmount: offer })) {
      setOffer('');
      setOffering(false);
    }
  };

  const sendPhoto = async (file) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) return setError(t('Pick a photo'));
    if (file.size > 8 * 1024 * 1024) return setError(t('The photo is too big (max 8 MB)'));
    setUploading(true);
    setError('');
    try {
      const { url } = await uploadImage(file);
      await send({ type: 'image', imageUrl: url });
    } catch (e) {
      setError(e.message);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const toggleBlock = async () => {
    if (!info.blocked && !window.confirm(`Block ${info.other.name}? You will not be able to message each other.`)) return;
    try {
      if (info.blocked) await api.del(`/users/${info.other._id}/block`);
      else await api.post(`/users/${info.other._id}/block`);
      setInfo({ ...info, blocked: !info.blocked });
    } catch (e) {
      setError(e.message);
    }
  };

  if (error && !info) return <p className="error pad">{error}</p>;
  if (!info) return <p className="muted pad">{t('Loading...')}</p>;

  const locked = info.blocked || info.blockedByThem || !info.listing || !['active', 'sold'].includes(info.listing.status);
  // "Seen" goes under my newest message once the other person has opened the chat after it.
  const mine = messages.filter((m) => String(m.sender) === String(user.id));
  const lastMine = mine[mine.length - 1];
  const seen = lastMine && info.otherReadAt && new Date(info.otherReadAt) >= new Date(lastMine.createdAt);

  return (
    <div className="conversation">
      <div className="conv-head">
        <Link to="/chats" className="back" aria-label={t('Back')}>
          ←
        </Link>
        <Avatar name={info.other.name} online={info.other.online} />
        <div className="conv-title">
          <Link to={`/u/${info.other._id}`}>
            <strong>{info.other.name}</strong>
          </Link>
          <small className={isTyping ? 'typing' : 'muted'}>
            {isTyping ? t('typing...') : info.other.online ? t('Online') : t('Offline')}
          </small>
        </div>
        <button className="link" onClick={toggleBlock}>
          {info.blocked ? t('Unblock') : t('Block')}
        </button>
      </div>

      {info.listing && (
        <Link to={`/listings/${info.listing._id}`} className="conv-ad">
          {info.listing.image ? <img src={info.listing.image} alt="" /> : <span className="noimg" />}
          <span>
            <strong>{formatPrice(info.listing.price)}</strong>
            <small>{info.listing.title}</small>
          </span>
          {info.listing.status !== 'active' && <span className="badge">{t(info.listing.status)}</span>}
        </Link>
      )}

      <p className="safety slim">
        {t('Never pay in advance. Meet in a public place and check the item first.')} <Link to="/info/safety">{t('Safety tips')}</Link>
      </p>

      <div className="messages">
        {messages.length === 0 && <p className="muted center">{t('Say hello to start the chat.')}</p>}
        {messages.map((m) => {
          const isMine = String(m.sender) === String(user.id);
          return (
            <div key={m._id} className={`bubble-row ${isMine ? 'mine' : ''}`}>
              <div className={`bubble ${m.type === 'offer' ? 'offer' : ''} ${m.type === 'image' ? 'photo' : ''}`}>
                {m.type === 'offer' && (
                  <strong>
                    {t('Offer')}: {formatPrice(m.offerAmount)}
                  </strong>
                )}
                {m.type === 'image' && (
                  <a href={m.imageUrl} target="_blank" rel="noreferrer">
                    <img src={m.imageUrl} alt={t('Photo')} loading="lazy" />
                  </a>
                )}
                {m.text && <span>{m.text}</span>}
                <small className="muted">
                  {timeAgo(m.createdAt)}
                  {m === lastMine && <span className="seen">{seen ? ` · ${t('Seen')}` : ` · ${t('Sent')}`}</span>}
                </small>
                {m.flagged && (
                  <small className="warn">{t('Careful: this message mentions payment or a common scam phrase. Never pay before you see the item.')}</small>
                )}
              </div>
            </div>
          );
        })}
        {isTyping && (
          <div className="bubble-row">
            <div className="bubble typing-bubble" aria-label={t('typing...')}>
              <span />
              <span />
              <span />
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {error && <p className="error pad">{error}</p>}

      {locked ? (
        <p className="muted pad">
          {info.blocked
            ? t('You blocked this person. Unblock to chat again.')
            : info.blockedByThem
              ? t('You cannot message this person.')
              : t('This ad is no longer available.')}
        </p>
      ) : (
        <>
          {messages.length === 0 && (
            <div className="quick">
              {meta?.quickReplies.map((q) => (
                <button key={q} type="button" className="chip" onClick={() => send({ type: 'text', text: q })}>
                  {t(q)}
                </button>
              ))}
            </div>
          )}
          {offering ? (
            <form className="composer" onSubmit={submitOffer}>
              <input type="number" min="0" value={offer} onChange={(e) => setOffer(e.target.value)} placeholder={t('Your offer (Rs.)')} autoFocus required />
              <button type="submit">{t('Send offer')}</button>
              <button type="button" className="secondary" onClick={() => setOffering(false)} aria-label={t('Cancel')}>
                ✕
              </button>
            </form>
          ) : (
            <form className="composer" onSubmit={submit}>
              <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => sendPhoto(e.target.files?.[0])} />
              <button type="button" className="icon-btn" onClick={() => fileRef.current?.click()} disabled={uploading} title={t('Send a photo')} aria-label={t('Send a photo')}>
                {uploading ? '…' : '📷'}
              </button>
              {info.role === 'buyer' && (
                <button type="button" className="icon-btn" onClick={() => setOffering(true)} title={t('Make an offer')} aria-label={t('Make an offer')}>
                  Rs
                </button>
              )}
              <input value={text} onChange={(e) => onType(e.target.value)} placeholder={t('Type a message...')} maxLength={1000} />
              <button type="submit" disabled={!text.trim()}>
                {t('Send')}
              </button>
            </form>
          )}
        </>
      )}
    </div>
  );
}

export default function Chats() {
  const { id } = useParams();
  const { t } = useI18n();

  return (
    <div className={`chat-layout ${id ? 'has-active' : ''}`}>
      <aside className="chat-list">
        <h1 className="pad">{t('Messages')}</h1>
        <Inbox activeId={id} />
      </aside>
      <section className="chat-main">
        {id ? (
          <Conversation key={id} id={id} />
        ) : (
          <p className="muted pad desktop-only">{t('Pick a chat on the left, or start one from an ad.')}</p>
        )}
      </section>
    </div>
  );
}
