import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useI18n } from '../i18n.jsx';
import { adState, daysLeft, formatPrice, imgUrl } from '../format.js';
import ListingCard from '../components/ListingCard.jsx';
import Icon from '../components/Icon.jsx';

const AD_TABS = ['active', 'pending', 'inactive', 'sold', 'expired'];
const TAB_NAMES = { active: 'Active', pending: 'Pending', inactive: 'Hidden', sold: 'Sold', expired: 'Expired' };

function AdRow({ ad, onChange }) {
  const { t } = useI18n();
  const [message, setMessage] = useState('');
  const state = adState(ad);
  const left = daysLeft(ad.expiresAt);

  const act = async (fn, ok) => {
    setMessage('');
    try {
      await fn();
      if (ok) setMessage(ok);
      onChange();
    } catch (e) {
      setMessage(e.message);
    }
  };

  const [confirming, setConfirming] = useState(false);
  const status = {
    active: left === 0 ? t('Expires today') : `${t('Live')} · ${left} ${left === 1 ? t('day left') : t('days left')}`,
    expired: t('Expired: buyers cannot see it'),
    pending: t('Waiting for review'),
    inactive: t('Hidden from buyers'),
    sold: t('Sold'),
  }[state];

  const [menu, setMenu] = useState(false);
  const renewSoon = state === 'expired' || (state === 'active' && left !== null && left <= 2);
  const renew = () => act(() => api.post(`/listings/${ad._id}/renew`), t('Renewed for 9 more days'));
  const setStatus = (status) => act(() => api.patch(`/listings/${ad._id}/status`, { status }));

  return (
    <div className="ad-row">
      <Link to={`/listings/${ad._id}`} className="ad-thumb">
        {ad.images?.[0] ? <img src={imgUrl(ad.images[0].url, 200)} alt="" loading="lazy" decoding="async" /> : <div className="noimg" />}
      </Link>
      <div className="ad-main">
        <Link to={`/listings/${ad._id}`} className="ad-title">
          {ad.title}
        </Link>
        <strong className="ad-price">{formatPrice(ad.price)}</strong>
        <span className={`status-pill ${state} ${state === 'active' && left !== null && left <= 2 ? 'soon' : ''}`}>{status}</span>
        {ad.moderationNote && <small className="error">{ad.moderationNote}</small>}
        {message && <small className="notice">{message}</small>}
      </div>
      <div className="ad-stats">
        <span>
          <Icon name="eye" size={16} /> <b>{ad.stats.views}</b> {t('views')}
        </span>
        <span>
          <Icon name="heart" size={16} /> <b>{ad.stats.favorites}</b> {t('saves')}
        </span>
        <span>
          <Icon name="chat" size={16} /> <b>{ad.stats.chats}</b> {t('chats')}
        </span>
      </div>
      <div className="ad-actions">
        {renewSoon ? (
          <button className="small" onClick={renew}>
            <Icon name="refresh" size={16} /> {t('Renew')}
          </button>
        ) : state === 'active' ? (
          <button className="secondary small outline" onClick={() => setStatus('sold')}>
            <Icon name="check" size={16} /> {t('Mark as sold')}
          </button>
        ) : ['inactive', 'sold'].includes(state) ? (
          <button className="small" onClick={() => setStatus('active')}>
            {t('Show again')}
          </button>
        ) : null}
        <Link className="button secondary small outline" to={`/listings/${ad._id}/edit`}>
          <Icon name="edit" size={16} /> {t('Edit')}
        </Link>
        <div className="menu-wrap">
          <button className="secondary small icon-only" onClick={() => setMenu(!menu)} aria-label={t('More actions')} aria-expanded={menu}>
            <Icon name="more" size={18} strokeWidth={3} />
          </button>
          {menu && (
            <div className="menu" role="menu" onClick={() => setMenu(false)}>
              {!renewSoon && ['active', 'inactive'].includes(state) && (
                <button role="menuitem" onClick={renew}>
                  <Icon name="refresh" size={16} /> {t('Renew (back to top)')}
                </button>
              )}
              {renewSoon && state === 'active' && (
                <button role="menuitem" onClick={() => setStatus('sold')}>
                  <Icon name="check" size={16} /> {t('Mark as sold')}
                </button>
              )}
              {state === 'active' && (
                <button role="menuitem" onClick={() => setStatus('inactive')}>
                  <Icon name="eyeOff" size={16} /> {t('Hide from buyers')}
                </button>
              )}
              <button role="menuitem" className="danger-text" onClick={() => setConfirming(true)}>
                <Icon name="trash" size={16} /> {t('Delete')}
              </button>
            </div>
          )}
        </div>
      </div>
      {confirming && (
        <div className="confirm-bar">
          <span>{t('Delete this ad for good? This cannot be undone.')}</span>
          <button className="danger small" onClick={() => act(() => api.del(`/listings/${ad._id}`))}>
            {t('Yes, delete')}
          </button>
          <button className="secondary small" onClick={() => setConfirming(false)}>
            {t('Cancel')}
          </button>
        </div>
      )}
    </div>
  );
}

function SavedSearches() {
  const { t } = useI18n();
  const [items, setItems] = useState(null);
  const load = useCallback(() => api.get('/saved-searches').then((d) => setItems(d.items)).catch(() => setItems([])), []);
  useEffect(() => {
    load();
  }, [load]);

  if (!items) return <p className="muted">{t('Loading...')}</p>;
  if (items.length === 0) return <p className="muted">No saved searches yet. Search for something on the home page, then use "{t('Save this search')}".</p>;

  return (
    <ul className="saved-list">
      {items.map((s) => (
        <li key={s._id} className="saved-row">
          <div>
            <strong>{s.name}</strong>
            <br />
            <small className="muted">
              {Object.entries(s.params)
                .map(([k, v]) => `${k}: ${v}`)
                .join(' · ')}
            </small>
          </div>
          <div className="ad-actions">
            <Link className="button secondary small" to={`/?${new URLSearchParams(s.params)}`}>
              Open
            </Link>
            <label className="check inline">
              <input
                type="checkbox"
                checked={s.alerts}
                onChange={async (e) => {
                  await api.patch(`/saved-searches/${s._id}`, { alerts: e.target.checked });
                  load();
                }}
              />
              Alerts
            </label>
            <button
              className="danger small"
              onClick={async () => {
                await api.del(`/saved-searches/${s._id}`);
                load();
              }}
            >
              {t('Delete')}
            </button>
          </div>
        </li>
      ))}
    </ul>
  );
}

export default function MyAds() {
  const { t } = useI18n();
  const [tab, setTab] = useState('active');
  const [tipHidden, setTipHidden] = useState(false);
  const [mine, setMine] = useState(null);
  const [saved, setSaved] = useState(null);

  const loadMine = useCallback(() => api.get('/listings/mine').then((d) => setMine(d.items)).catch(() => setMine([])), []);
  useEffect(() => {
    loadMine();
    api.get('/favorites').then((d) => setSaved(d.items)).catch(() => setSaved([]));
  }, [loadMine]);

  const inTab = (name) => (mine ?? []).filter((a) => adState(a) === name);

  return (
    <>
      <h1>{t('My ads')}</h1>
      <div className="seg" role="tablist">
        {AD_TABS.map((name) => {
          const n = inTab(name).length;
          return (
            <button key={name} role="tab" aria-selected={tab === name} className={`${tab === name ? 'on' : ''} ${n === 0 ? 'empty-tab' : ''}`} onClick={() => setTab(name)}>
              {t(TAB_NAMES[name])} <span className="seg-n">{n}</span>
            </button>
          );
        })}
        <span className="seg-sep" aria-hidden="true" />
        <button role="tab" aria-selected={tab === 'saved'} className={tab === 'saved' ? 'on' : ''} onClick={() => setTab('saved')}>
          <Icon name="heart" size={15} /> {t('Saved ads')} {saved?.length > 0 && <span className="seg-n">{saved.length}</span>}
        </button>
        <button role="tab" aria-selected={tab === 'searches'} className={tab === 'searches' ? 'on' : ''} onClick={() => setTab('searches')}>
          <Icon name="bell" size={15} /> {t('Saved searches')}
        </button>
      </div>

      {AD_TABS.includes(tab) && (
        <>
          {!mine && <p className="muted">{t('Loading...')}</p>}
          {mine && inTab(tab).length === 0 && (
            <div className="empty">
              <p>
                <strong>{tab === 'active' ? t('You have no live ads yet') : t('Nothing here')}</strong>
              </p>
              {tab === 'active' && (
                <>
                  <p className="muted">{t('Post your first ad in 2 minutes. It is free.')}</p>
                  <Link to="/post" className="button sell">
                    + {t('Post an ad')}
                  </Link>
                </>
              )}
            </div>
          )}
          {tab === 'active' && !tipHidden && inTab('active').some((a) => a.stats.views === 0) && (
            <p className="tip-banner">
              <Icon name="bulb" size={18} /> <span>{t('No views yet? Share your ad on WhatsApp or Facebook from the ad page.')}</span>
              <button className="link" onClick={() => setTipHidden(true)} aria-label={t('Close')}>
                <Icon name="close" size={16} />
              </button>
            </p>
          )}
          {inTab(tab).map((ad) => (
            <AdRow key={ad._id} ad={ad} onChange={loadMine} />
          ))}
        </>
      )}

      {tab === 'saved' && (
        <>
          {saved?.length === 0 && (
            <div className="empty">
              <p className="muted">{t('Tap the heart on an ad to save it here.')}</p>
            </div>
          )}
          <div className="grid">
            {saved?.map((item) => (
              <ListingCard key={item._id} item={item} />
            ))}
          </div>
        </>
      )}

      {tab === 'searches' && <SavedSearches />}
    </>
  );
}
