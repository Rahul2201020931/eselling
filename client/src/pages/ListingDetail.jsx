import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { useData } from '../data.jsx';
import { useI18n } from '../i18n.jsx';
import { adState, daysLeft, formatPrice, imgUrl, rememberListing, timeAgo } from '../format.js';
import Avatar from '../components/Avatar.jsx';
import HeartButton from '../components/HeartButton.jsx';
import ListingCard from '../components/ListingCard.jsx';
import ShareButtons from '../components/ShareButtons.jsx';
import Stars from '../components/Stars.jsx';
import { LazyMapView } from '../components/LazyMap.jsx';
import { formatDistance, loadLocation } from '../location.js';
import Icon from '../components/Icon.jsx';

// Nepali mobile numbers for WhatsApp / Viber links: 98XXXXXXXX -> 97798XXXXXXXX.
const intlNumber = (phone) => {
  const digits = String(phone).replace(/\D/g, '');
  if (digits.startsWith('977')) return digits;
  return digits.length === 10 && digits.startsWith('9') ? `977${digits}` : digits;
};

const UNITS = { kilometres: 'km', areaSqFt: 'sq ft', ageMonths: 'months', ageYears: 'years' };
const specValue = (f, v) =>
  f.type === 'number' && f.key !== 'year' ? `${Number(v).toLocaleString('en-IN')}${UNITS[f.key] ? ` ${UNITS[f.key]}` : ''}` : String(v);

// Straight-line km from the visitor's saved location to the ad (pin, or district centre).
function distanceTo(listing, centers) {
  const me = loadLocation();
  if (me?.mode !== 'near' || !me.lat) return null;
  const spot = listing.pin ?? (centers?.[listing.location?.district] ? { lat: centers[listing.location.district][0], lng: centers[listing.location.district][1] } : null);
  if (!spot) return null;
  const rad = Math.PI / 180;
  const a = Math.sin(((spot.lat - me.lat) * rad) / 2) ** 2 + Math.cos(me.lat * rad) * Math.cos(spot.lat * rad) * Math.sin(((spot.lng - me.lng) * rad) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(a));
}

export default function ListingDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const { meta } = useData();
  const { t, label } = useI18n();
  const navigate = useNavigate();
  const [listing, setListing] = useState(null);
  const [similar, setSimilar] = useState([]);
  const [photo, setPhoto] = useState(0);
  const [message, setMessage] = useState('');
  const [contact, setContact] = useState(null);
  const [error, setError] = useState('');
  const [reporting, setReporting] = useState(false);

  useEffect(() => {
    setListing(null);
    setPhoto(0);
    setError('');
    api
      .get(`/listings/${id}`)
      .then((l) => {
        setListing(l);
        rememberListing(l);
      })
      .catch((e) => setError(e.message));
    api.get(`/listings/${id}/similar`).then((d) => setSimilar(d.items)).catch(() => setSimilar([]));
  }, [id]);

  if (error) return <p className="error">{error}</p>;
  if (!listing) return <p className="muted">{t('Loading...')}</p>;

  const isOwner = user && listing.seller?._id === user.id;
  const isAdmin = user?.role === 'admin';
  const state = adState(listing);
  const fields = meta?.categoryTree[listing.category]?.fields ?? [];
  const left = daysLeft(listing.expiresAt);

  const run = async (fn, okMessage) => {
    setMessage('');
    try {
      await fn();
      if (okMessage) setMessage(okMessage);
    } catch (e) {
      setMessage(e.message);
    }
  };

  const startChat = () =>
    run(async () => {
      const { id: chatId } = await api.post('/chats', { listingId: id });
      navigate(`/chats/${chatId}`);
    });

  const showPhone = () =>
    run(async () => {
      try {
        setContact(await api.get(`/listings/${id}/contact`));
      } catch (e) {
        if (e.data?.chatOnly) setMessage(e.message);
        else throw e;
      }
    });

  // After a change, load the ad again so the page shows exactly what the server now has.
  const reload = async () => setListing(await api.get(`/listings/${id}`));
  const changeStatus = (status) =>
    run(async () => {
      await api.patch(`/listings/${id}/status`, { status });
      await reload();
    });
  const renew = () =>
    run(async () => {
      await api.post(`/listings/${id}/renew`);
      await reload();
    }, `Renewed for another ${meta?.adLifetimeDays ?? 9} days`);

  const sendReport = async (e) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    await run(() => api.post(`/listings/${id}/report`, { reason: form.get('reason'), note: form.get('note') || undefined }), 'Thanks, we will review this ad.');
    setReporting(false);
  };

  return (
    <>
    <article className="detail">
      <div className="photos">
        {listing.images.length === 0 ? (
          <div className="noimg big">No photo</div>
        ) : (
          <>
            <div className="photo-frame">
              <img className="main-photo" src={imgUrl(listing.images[photo]?.url, 1000)} alt={listing.title} fetchpriority="high" />
              <button type="button" className="photo-back" onClick={() => navigate(-1)} aria-label={t('Back')}>
                <Icon name="back" />
              </button>
              {listing.images.length > 1 && (
                <span className="photo-count">
                  {photo + 1} / {listing.images.length}
                </span>
              )}
            </div>
            {listing.images.length > 1 && (
              <div className="thumbs">
                {listing.images.map((img, i) => (
                  <button key={img.url} type="button" className={`thumb-btn ${i === photo ? 'on' : ''}`} onClick={() => setPhoto(i)}>
                    <img src={imgUrl(img.url, 120)} alt="" loading="lazy" decoding="async" />
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      <div className="info">
        {state !== 'active' && <p className={`banner ${state}`}>{t({ sold: 'Sold', expired: 'Expired', pending: 'Pending', inactive: 'Hidden', removed: 'Removed' }[state] || state)}</p>}
        {listing.moderationNote && <p className="notice">{listing.moderationNote}</p>}
        {state === 'pending' && <p className="notice">An admin is checking this ad. You will get a notification when it is approved.</p>}

        <div className="title-row">
          <h1>{listing.title}</h1>
          <HeartButton id={listing._id} className="big" />
        </div>
        <p className="price">
          {formatPrice(listing.price)}
          {listing.priceType === 'negotiable' && <span className="pill-green">{t('Negotiable')}</span>}
        </p>
        <p className="crumbs muted small-text">
          {label(listing.category)} › {label(listing.subcategory)}
        </p>
        <p className="facts">
          <span>
            <Icon name="pin" size={16} /> {listing.location.area ? `${listing.location.area}, ` : ''}{listing.location.district}</span>
          {distanceTo(listing, meta?.districtCenters) !== null && (
            <span className="distance-inline">{formatDistance(distanceTo(listing, meta?.districtCenters))} {t('from you')}</span>
          )}
          <span>
            <Icon name="clock" size={16} /> {timeAgo(listing.refreshedAt || listing.createdAt)}</span>
          <span className="cond">{t(listing.condition)}</span>
        </p>
        {(isOwner || isAdmin) && (
          <p className="muted small-text">
            👁 {listing.views} {t('Views').toLowerCase()} · ♡ {listing.favoritesCount} {t('Saves').toLowerCase()}
          </p>
        )}

        {!isOwner && state === 'active' && (
          <div className="actions" id="contact">
            {user ? (
              <button className="big-action" onClick={startChat}>
                <Icon name="chat" /> {t('Chat with seller')}
              </button>
            ) : (
              <Link className="button big-action" to="/login">
                {t('Log in to chat')}
              </Link>
            )}
            {listing.phoneVisible ? (
              contact ? (
                <div className="contact">
                  <span>
                    {contact.name}: <strong>{contact.phone}</strong>
                  </span>
                  <span className="contact-links">
                    <a className="button secondary small" href={`tel:${contact.phone}`}>
                      📞 {t('Call')}
                    </a>
                    <a className="button small whatsapp" href={`https://wa.me/${intlNumber(contact.phone)}?text=${encodeURIComponent(`Hi, is "${listing.title}" still available?`)}`} target="_blank" rel="noreferrer">
                      WhatsApp
                    </a>
                    <a className="button small viber" href={`viber://chat?number=%2B${intlNumber(contact.phone)}`}>
                      Viber
                    </a>
                  </span>
                </div>
              ) : user ? (
                <button className="secondary" onClick={showPhone}>
                  <Icon name="phone" size={18} /> {t('Show phone number')}
                </button>
              ) : (
                <p className="muted small-text">{t('Log in to see the phone number.')}</p>
              )
            ) : (
              <p className="muted small-text phone-private">
                <Icon name="shield" size={14} /> {t('The seller keeps their number private. Chat with them, and ask for it in the chat if you need it.')}
              </p>
            )}
          </div>
        )}

        {listing.seller && (
          <Link to={`/u/${listing.seller._id}`} className="seller-card">
            <Avatar name={listing.seller.name} src={listing.seller.avatar} />
            <span>
              <strong>{listing.seller.name}</strong>
              <br />
              <small className="muted">
                {t('Member since')} {new Date(listing.seller.createdAt).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })}
                {listing.sellerStats?.soldAds > 0 && ` · ${listing.sellerStats.soldAds} ${t('sold')}`}
              </small>
              <br />
              {listing.sellerStats?.trusted && <span className="badge trusted">✓ {t('Trusted seller')}</span>}{' '}
              {listing.sellerStats?.reviewCount > 0 && (
                <small>
                  <Stars value={listing.sellerStats.avgRating} /> {listing.sellerStats.avgRating} ({listing.sellerStats.reviewCount})
                </small>
              )}
            </span>
            <span className="seller-more">{t('View profile')} ›</span>
          </Link>
        )}

        {fields.some((f) => listing.attributes?.[f.key] !== undefined) && (
          <dl className="specs">
            {fields
              .filter((f) => listing.attributes?.[f.key] !== undefined)
              .map((f) => (
                <div key={f.key}>
                  <dt>{f.label}</dt>
                  <dd>{f.type === 'select' ? label(String(listing.attributes[f.key])) : specValue(f, listing.attributes[f.key])}</dd>
                </div>
              ))}
          </dl>
        )}

        <h2 className="sub-h">{t('Description')}</h2>
        <p className="description">{listing.description || '-'}</p>
        {state === 'active' && listing.expiresAt && (
          <p className="muted small-text">
            {t('Expires on')} {new Date(listing.expiresAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
            {left !== null && ` (${left === 0 ? t('today') : `${left} ${left === 1 ? t('day left') : t('days left')}`})`}
          </p>
        )}

        {isOwner && (
          <div className="owner-box">
            {state === 'expired' && <p className="notice">This ad has expired and is no longer shown to buyers. Renew it to show it again.</p>}
            {state === 'active' && left !== null && <p className="muted small-text">Expires in {left} days</p>}
            <div className="actions">
              <Link className="button secondary" to={`/listings/${id}/edit`}>
                {t('Edit')}
              </Link>
              {['active', 'expired', 'inactive'].includes(state) && (
                <button className="secondary" onClick={renew}>
                  {t('Renew')}
                </button>
              )}
              {state === 'active' && (
                <button className="secondary" onClick={() => changeStatus('inactive')}>
                  {t('Hide')}
                </button>
              )}
              {['inactive', 'sold'].includes(state) && (
                <button className="secondary" onClick={() => changeStatus('active')}>
                  {t('Show again')}
                </button>
              )}
              {state === 'active' && (
                <button className="secondary" onClick={() => changeStatus('sold')}>
                  {t('Mark as sold')}
                </button>
              )}
              <button
                className="danger"
                onClick={async () => {
                  if (!window.confirm('Delete this ad?')) return;
                  await run(() => api.del(`/listings/${id}`));
                  navigate('/my-ads');
                }}
              >
                {t('Delete')}
              </button>
            </div>
          </div>
        )}

        {!isOwner && isAdmin && (
          <div className="actions">
            <Link className="button secondary" to={`/listings/${id}/edit`}>
              {t('Edit')} (admin)
            </Link>
          </div>
        )}

        <ShareButtons title={listing.title} path={`/listings/${id}`} />

        {user && !isOwner && (
          <div className="report-box">
            {reporting ? (
              <form onSubmit={sendReport} className="inline-form">
                <select name="reason" required defaultValue="">
                  <option value="" disabled>
                    Why are you reporting this ad?
                  </option>
                  {meta?.reportReasons.map((r) => (
                    <option key={r} value={r}>
                      {label(r)}
                    </option>
                  ))}
                </select>
                <input name="note" placeholder="Tell us more (optional)" maxLength={1000} />
                <button type="submit" className="danger small">
                  {t('Report')}
                </button>
                <button type="button" className="secondary small" onClick={() => setReporting(false)}>
                  Cancel
                </button>
              </form>
            ) : (
              <button className="link muted-link" onClick={() => setReporting(true)}>
                <Icon name="flag" size={15} /> {t('Report this ad')}
              </button>
            )}
          </div>
        )}
        {message && <p className="notice">{message}</p>}

        <p className="safety">
          {t('Safety')}: {t('Meet in a public place, check the item before paying, and never send money in advance.')}{' '}
          <Link to="/info/safety">{t('Safety tips')}</Link>
        </p>
      </div>

      {listing.pin && (
        <div className="detail-map">
          <h2 className="sub-h">
            {t('Approximate location')} <small className="muted">· {listing.location.district}</small>
          </h2>
          <LazyMapView pin={listing.pin} />
        </div>
      )}

      {/* Phone: the main actions stay at the bottom of the screen while scrolling. */}
      {!isOwner && state === 'active' && (
        <div className="buy-bar">
          <span className="buy-price">
            <strong>{formatPrice(listing.price)}</strong>
            {listing.priceType === 'negotiable' && <small>{t('Negotiable')}</small>}
          </span>
          {listing.phoneVisible && user && !contact && (
            <button className="secondary" onClick={showPhone} aria-label={t('Show phone number')}>
              📞
            </button>
          )}
          {contact && (
            <a className="button secondary" href={`tel:${contact.phone}`} aria-label={t('Call')}>
              📞
            </a>
          )}
          {user ? (
            <button onClick={startChat}>
              <Icon name="chat" /> {t('Chat')}
            </button>
          ) : (
            <Link className="button" to="/login">
              {t('Log in to chat')}
            </Link>
          )}
        </div>
      )}
    </article>

    {/* Kept outside .detail so the sticky info column can't slide over it. */}
    {similar.length > 0 && (
      <section className="section similar-ads">
        <h2>{t('Similar ads')}</h2>
        <div className="grid">
          {similar.map((s) => (
            <ListingCard key={s._id} item={s} />
          ))}
        </div>
      </section>
    )}
    </>
  );
}
