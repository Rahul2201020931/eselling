import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, uploadImage } from '../api.js';
import { useAuth } from '../auth.jsx';
import { useData } from '../data.jsx';
import { useI18n } from '../i18n.jsx';
import { formatPrice, imgUrl, timeAgo } from '../format.js';
import Avatar from '../components/Avatar.jsx';
import Icon from '../components/Icon.jsx';

const clock = (d) => new Date(d).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const dayLabel = (d) => {
  const date = new Date(d);
  const today = new Date();
  const yesterday = new Date(Date.now() - 86400000);
  if (date.toDateString() === today.toDateString()) return 'Today';
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
};
// Nepali mobile numbers for WhatsApp / Viber links: 98XXXXXXXX -> 97798XXXXXXXX.
const intlNumber = (phone) => {
  const digits = String(phone).replace(/\D/g, '');
  if (digits.startsWith('977')) return digits;
  return digits.length === 10 && digits.startsWith('9') ? `977${digits}` : digits;
};
const PHONE_STATUS = { 'phone-request': 'pending', 'phone-shared': 'shared', 'phone-declined': 'declined' };

const SAFETY_KEY = 'chatSafetySeen';
const safetyDismissed = () => {
  try {
    return localStorage.getItem(SAFETY_KEY) === '1';
  } catch {
    return false;
  }
};


function Inbox({ activeId }) {
  const { t } = useI18n();
  const { unreadChats, socket, live } = useData();
  const [items, setItems] = useState(null);
  const [filter, setFilter] = useState('all');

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

  const shown = items.filter((c) => filter === 'all' || (filter === 'buying' ? c.role === 'buyer' : c.role === 'seller'));
  return (
    <>
    <div className="inbox-tabs" role="tablist">
      {[
        ['all', t('All')],
        ['buying', t('Buying')],
        ['selling', t('Selling')],
      ].map(([key, name]) => (
        <button key={key} role="tab" aria-selected={filter === key} className={filter === key ? 'on' : ''} onClick={() => setFilter(key)}>
          {name}
        </button>
      ))}
    </div>
    {shown.length === 0 && <p className="muted pad small-text">{filter === 'buying' ? t('You have not asked about any ads yet.') : t('No one has messaged you about your ads yet.')}</p>}
    <ul className="inbox">
      {shown.map((c) => (
        <li key={c.id}>
          <Link to={`/chats/${c.id}`} className={`inbox-row ${c.id === activeId ? 'on' : ''}`}>
            {c.listing?.image ? (
              <span className="inbox-thumb">
                <img src={imgUrl(c.listing.image, 100)} alt="" loading="lazy" />
                {c.other.online && <span className="online-dot" title="Online" />}
              </span>
            ) : (
              <Avatar name={c.other.name} src={c.other.avatar} online={c.other.online} />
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
    </>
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
  const [menu, setMenu] = useState(false);
  const [showSafety, setShowSafety] = useState(() => !safetyDismissed());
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

  // Phone numbers: the buyer asks, the seller shares or declines. Nothing is shown on the ad itself.
  const [phoneBusy, setPhoneBusy] = useState(false);
  const phoneAction = async (action) => {
    setError('');
    setPhoneBusy(true);
    try {
      addMessages([await api.post(`/chats/${id}/phone/${action}`)]);
    } catch (e) {
      setError(e.data?.needsPhone ? t('Add your phone number in your profile first, then share it here.') : e.message);
    } finally {
      setPhoneBusy(false);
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
  // Latest phone message wins; fall back to what the server said (older messages may not be loaded).
  const lastPhoneMsg = [...messages].reverse().find((m) => PHONE_STATUS[m.type]);
  const phoneStatus = lastPhoneMsg ? PHONE_STATUS[lastPhoneMsg.type] : info.phoneStatus;
  const sharedPhone = [...messages].reverse().find((m) => m.type === 'phone-shared')?.phone;
  const isSeller = info.role === 'seller';
  const canAskPhone = !isSeller && !locked && phoneStatus !== 'pending' && phoneStatus !== 'shared';

  return (
    <div className="conversation">
      <div className="conv-head">
        <Link to="/chats" className="back" aria-label={t('Back')}>
          ←
        </Link>
        <Avatar name={info.other.name} src={info.other.avatar} online={info.other.online} />
        <div className="conv-title">
          <Link to={`/u/${info.other._id}`}>
            <strong>{info.other.name}</strong>
          </Link>
          <small className={isTyping ? 'typing' : 'muted'}>
            {isTyping ? t('typing...') : info.other.online ? t('Online') : t('Offline')}
          </small>
        </div>
        {sharedPhone && !isSeller ? (
          <a className="icon-btn plain head-phone" href={`tel:${sharedPhone}`} aria-label={t('Call')} title={t('Call')}>
            <Icon name="phone" size={20} />
          </a>
        ) : canAskPhone ? (
          <button className="icon-btn plain head-phone" onClick={() => phoneAction('request')} disabled={phoneBusy} aria-label={t('Ask for phone number')} title={t('Ask for phone number')}>
            <Icon name="phone" size={20} />
          </button>
        ) : null}
        <div className="menu-wrap">
          <button className="icon-btn plain" onClick={() => setMenu(!menu)} aria-label={t('More')} aria-expanded={menu}>
            <Icon name="more" size={22} strokeWidth={3} />
          </button>
          {menu && (
            <div className="menu" role="menu">
              <Link to={`/u/${info.other._id}`} role="menuitem">
                {t('View profile')}
              </Link>
              {info.listing && (
                <Link to={`/listings/${info.listing._id}`} role="menuitem">
                  {t('View ad')}
                </Link>
              )}
              {canAskPhone && (
                <button
                  role="menuitem"
                  onClick={() => {
                    setMenu(false);
                    phoneAction('request');
                  }}
                >
                  {t('Ask for phone number')}
                </button>
              )}
              {isSeller && !locked && phoneStatus !== 'shared' && (
                <button
                  role="menuitem"
                  onClick={() => {
                    setMenu(false);
                    phoneAction('share');
                  }}
                >
                  {t('Share my phone number')}
                </button>
              )}
              <button
                role="menuitem"
                className="danger-text"
                onClick={() => {
                  setMenu(false);
                  toggleBlock();
                }}
              >
                {info.blocked ? t('Unblock') : t('Block')} {info.other.name}
              </button>
            </div>
          )}
        </div>
      </div>

      {info.listing && (
        <Link to={`/listings/${info.listing._id}`} className="conv-ad">
          {info.listing.image ? <img src={imgUrl(info.listing.image, 100)} alt="" /> : <span className="noimg" />}
          <span>
            <strong className="conv-ad-title">{info.listing.title}</strong>
            <small>{formatPrice(info.listing.price)}</small>
          </span>
          {info.listing.status !== 'active' && <span className="badge">{t(info.listing.status)}</span>}
          <Icon name="right" size={18} className="chev" />
        </Link>
      )}

      {showSafety && (
        <p className="safety slim">
          <span>
            <Icon name="shield" size={15} /> {t('Never pay in advance. Meet in public.')} <Link to="/info/safety">{t('Safety tips')}</Link>
          </span>
          <button
            className="link"
            aria-label={t('Close')}
            onClick={() => {
              setShowSafety(false);
              try {
                localStorage.setItem(SAFETY_KEY, '1');
              } catch {
                // ignore
              }
            }}
          >
            ✕
          </button>
        </p>
      )}

      <div className="messages">
        {messages.length === 0 && <p className="muted center">{t('Say hello to start the chat.')}</p>}
        {messages.map((m, i) => {
          const isMine = String(m.sender) === String(user.id);
          const newDay = i === 0 || new Date(messages[i - 1].createdAt).toDateString() !== new Date(m.createdAt).toDateString();
          // Show the time only on the last message of a run from the same person within 5 minutes.
          const next = messages[i + 1];
          const showTime = !next || String(next.sender) !== String(m.sender) || new Date(next.createdAt) - new Date(m.createdAt) > 5 * 60000 || m === lastMine;
          return (
            <div key={m._id} className="msg-group">
              {newDay && <div className="day-sep">{t(dayLabel(m.createdAt))}</div>}
              <div className={`bubble-row ${isMine ? 'mine' : ''}`}>
                {PHONE_STATUS[m.type] ? (
                  <div className={`phone-card ${m.type}`}>
                    {m.type === 'phone-request' && (
                      <>
                        <span className="phone-card-title">
                          <Icon name="phone" size={16} /> {isMine ? t('You asked for the phone number') : t('{name} asked for your phone number').replace('{name}', info.other.name)}
                        </span>
                        {isMine && m === lastPhoneMsg && <small className="muted">{t('Waiting for the seller to answer. Keep chatting here meanwhile.')}</small>}
                        {!isMine && isSeller && m === lastPhoneMsg && phoneStatus === 'pending' && !locked && (
                          <>
                            <small className="muted">{t('Only this buyer will see it, inside this chat.')}</small>
                            <span className="offer-actions">
                              <button className="small" onClick={() => phoneAction('share')} disabled={phoneBusy}>
                                ✓ {t('Share my number')}
                              </button>
                              <button className="secondary small" onClick={() => phoneAction('decline')} disabled={phoneBusy}>
                                {t('Keep chatting here')}
                              </button>
                            </span>
                          </>
                        )}
                      </>
                    )}
                    {m.type === 'phone-shared' && (
                      <>
                        <span className="phone-card-title">
                          <Icon name="phone" size={16} /> {isMine ? t('You shared your phone number') : t('{name} shared their phone number').replace('{name}', info.other.name)}
                        </span>
                        <strong className="phone-number">{m.phone}</strong>
                        {!isMine && (
                          <span className="contact-links">
                            <a className="button secondary small" href={`tel:${m.phone}`}>
                              📞 {t('Call')}
                            </a>
                            <a className="button small whatsapp" href={`https://wa.me/${intlNumber(m.phone)}`} target="_blank" rel="noreferrer">
                              WhatsApp
                            </a>
                            <a className="button small viber" href={`viber://chat?number=%2B${intlNumber(m.phone)}`}>
                              Viber
                            </a>
                          </span>
                        )}
                      </>
                    )}
                    {m.type === 'phone-declined' && (
                      <span className="phone-card-title">
                        💬 {isMine ? t('You chose to keep chatting here') : t('The seller prefers to keep chatting here')}
                      </span>
                    )}
                    <small className="muted">
                      {clock(m.createdAt)}
                      {m === lastMine && <span className="seen">{seen ? ` · ✓✓ ${t('Seen')}` : ` · ✓ ${t('Sent')}`}</span>}
                    </small>
                  </div>
                ) : m.type === 'offer' ? (
                  <div className="offer-card">
                    <span className="offer-top">
                      <small>{isMine ? t('You offered') : t('Offer received')}</small>
                      <span className="offer-status">{messages.slice(i + 1).some((x) => String(x.sender) !== String(m.sender)) ? t('Replied') : t('Waiting for reply')}</span>
                    </span>
                    <strong>{formatPrice(m.offerAmount)}</strong>
                    {info.listing && <small className="muted">{t('Asking price')}: {formatPrice(info.listing.price)}</small>}
                    {m.text && <span>{m.text}</span>}
                    {!isMine && info.role === 'seller' && !locked && (
                      <span className="offer-actions">
                        <button className="small" onClick={() => send({ type: 'text', text: `Deal! I accept ${formatPrice(m.offerAmount)}. When can we meet?` })}>
                          ✓ {t('Accept')}
                        </button>
                        <button className="secondary small" onClick={() => setText(`I can do ${formatPrice(Math.round((m.offerAmount + info.listing.price) / 2))}. `)}>
                          {t('Counter')}
                        </button>
                      </span>
                    )}
                    <small className="muted">
                      {clock(m.createdAt)}
                      {m === lastMine && <span className="seen">{seen ? ` · ✓✓ ${t('Seen')}` : ` · ✓ ${t('Sent')}`}</span>}
                    </small>
                  </div>
                ) : (
                  <div className={`bubble ${m.type === 'image' ? 'photo' : ''}`}>
                    {m.type === 'image' && (
                      <a href={m.imageUrl} target="_blank" rel="noreferrer">
                        <img src={imgUrl(m.imageUrl, 400)} alt={t('Photo')} loading="lazy" />
                      </a>
                    )}
                    {m.text && <span>{m.text}</span>}
                    {showTime && (
                      <small className="muted">
                        {clock(m.createdAt)}
                        {m === lastMine && <span className="seen">{seen ? ` · ✓✓ ${t('Seen')}` : ` · ✓ ${t('Sent')}`}</span>}
                      </small>
                    )}
                    {m.flagged && (
                      <small className="warn">{t('Careful: this message mentions payment or a common scam phrase. Never pay before you see the item.')}</small>
                    )}
                  </div>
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
          {!offering && messages.length < 2 && (
            <div className="quick">
              {(messages.length === 0 ? meta?.quickReplies : meta?.quickReplies.slice(0, 3))?.map((q) => (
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
                {uploading ? '…' : <Icon name="camera" />}
              </button>
              {info.role === 'buyer' && (
                <button type="button" className="icon-btn" onClick={() => setOffering(true)} title={t('Make an offer')} aria-label={t('Make an offer')}>
                  <Icon name="tag" />
                </button>
              )}
              <input value={text} onChange={(e) => onType(e.target.value)} placeholder={t('Type a message...')} maxLength={1000} />
              <button type="submit" className="send-btn" disabled={!text.trim()} aria-label={t('Send')}>
                <Icon name="send" />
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
        <p className="muted small-text pad inbox-hint">{t('Chats about ads you asked about and about your own ads appear here.')}</p>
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
