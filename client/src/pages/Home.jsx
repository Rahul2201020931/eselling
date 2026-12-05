import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { useData } from '../data.jsx';
import { useI18n } from '../i18n.jsx';
import { recentListings, imgUrl } from '../format.js';
import { detectPosition, loadLocation, nearestDistrict, saveLocation } from '../location.js';
import DistrictSelect from '../components/DistrictSelect.jsx';
import ListingCard from '../components/ListingCard.jsx';
import SearchBox from '../components/SearchBox.jsx';
import Icon from '../components/Icon.jsx';

export const CATEGORY_ICONS = {
  property: '🏠',
  vehicles: '🏍️',
  electronics: '📱',
  furniture: '🛋️',
  fashion: '👕',
  books: '📚',
  pets: '🐾',
  jobs: '💼',
  services: '🔧',
  other: '📦',
};

const RADII = ['', '5', '10', '25', '50'];
// Filters that live in the "Filters" panel (used to show how many are on).
const PANEL_KEYS = ['subcategory', 'province', 'district', 'minPrice', 'maxPrice', 'condition', 'postedWithin', 'withPhotos'];

export default function Home() {
  const [params, setParams] = useSearchParams();
  const { meta } = useData();
  const { user } = useAuth();
  const { t, label } = useI18n();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [pickingPlace, setPickingPlace] = useState(false);
  const [locating, setLocating] = useState(false);
  // On a fresh visit we look for the visitor's location before loading, so the first list is already "near me".
  const [autoLocate, setAutoLocate] = useState(() => !params.toString() && loadLocation()?.mode !== 'all');
  const recent = recentListings();

  const query = params.toString();
  const get = (key) => params.get(key) || '';
  const hasPoint = !!get('lat');

  // Change several filters at once in the address bar; the effect below reloads the list.
  const update = (changes, options) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value === '' || value === undefined || value === null) next.delete(key);
      else next.set(key, String(value));
    }
    if (!('page' in changes)) next.delete('page');
    setParams(next, options);
  };
  const setFilter = (key, value) => update({ [key]: value });

  const applySpot = (spot, options) => {
    saveLocation({ mode: 'near', ...spot });
    setPickingPlace(false);
    update({ lat: spot.lat, lng: spot.lng }, options);
  };

  const locateMe = async (options) => {
    setLocating(true);
    setMessage('');
    try {
      const pos = await detectPosition();
      applySpot({ ...pos, label: nearestDistrict(pos.lat, pos.lng, meta?.districtCenters) }, options);
    } catch (e) {
      setMessage(e.message);
      setPickingPlace(true);
    } finally {
      setLocating(false);
    }
  };

  const pickDistrict = (district) => {
    const c = meta?.districtCenters?.[district];
    if (c) applySpot({ lat: c[0], lng: c[1], label: district });
  };

  const showAllNepal = () => {
    saveLocation({ mode: 'all' });
    setPickingPlace(false);
    update({ lat: '', lng: '', radiusKm: '' });
  };

  // Fresh visit: use the saved place, or ask the browser once. If that fails, show all of Nepal.
  useEffect(() => {
    if (!autoLocate || !meta) return;
    const saved = loadLocation();
    if (saved?.mode === 'near' && saved.lat) {
      update({ lat: saved.lat, lng: saved.lng }, { replace: true });
      setAutoLocate(false);
      return;
    }
    detectPosition()
      .then((pos) => {
        saveLocation({ mode: 'near', ...pos, label: nearestDistrict(pos.lat, pos.lng, meta.districtCenters) });
        update({ lat: pos.lat, lng: pos.lng }, { replace: true });
      })
      .catch(() => setPickingPlace(true))
      .finally(() => setAutoLocate(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoLocate, meta]);

  // Clicking the logo goes back to a fresh home page: look up the location again.
  useEffect(() => {
    if (!query && !autoLocate && loadLocation()?.mode === 'near') setAutoLocate(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  useEffect(() => {
    if (autoLocate) return;
    setError('');
    api
      .get(`/listings?${query}`)
      .then(setData)
      .catch((e) => setError(e.message));
  }, [query, autoLocate]);

  const category = get('category');
  const categoryFields = category ? (meta?.categoryTree[category]?.fields.filter((f) => f.filterable) ?? []) : [];
  const page = Number(get('page') || 1);
  const panelCount = PANEL_KEYS.filter((k) => get(k)).length + [...params.keys()].filter((k) => k.startsWith('attr.')).length;
  const hasFilters = [...params.keys()].some((k) => !['page', 'sort', 'lat', 'lng', 'radiusKm'].includes(k));

  const saved = loadLocation();
  const placeName =
    (saved?.mode === 'near' && String(saved.lat) === get('lat') && saved.label) ||
    (hasPoint ? nearestDistrict(Number(get('lat')), Number(get('lng')), meta?.districtCenters) : null);

  const pickCategory = (c, sub = '') => {
    // attribute filters belong to one category, so they are cleared when it changes
    const cleared = {};
    for (const k of params.keys()) if (k.startsWith('attr.')) cleared[k] = '';
    update({ category: c, subcategory: sub, q: '', ...cleared });
  };

  const saveSearch = async () => {
    if (!user) return navigate('/login');
    const name = window.prompt(t('Name this search'), get('q') || (category ? label(category) : 'My search'));
    if (!name) return;
    const keep = {};
    for (const k of ['q', 'category', 'subcategory', 'province', 'district', 'condition', 'minPrice', 'maxPrice', 'withPhotos']) {
      if (get(k)) keep[k] = get(k);
    }
    try {
      await api.post('/saved-searches', { name, params: keep });
      setMessage(t('Search saved. You will get a notification when a matching ad is posted.'));
    } catch (e) {
      setMessage(e.message);
    }
  };

  let heading;
  if (get('q')) heading = `${t('Results for')} "${get('q')}"`;
  else if (category) heading = label(category);
  else heading = hasPoint ? t('Ads near you') : t('Latest ads in Nepal');

  return (
    <>
      <SearchBox initial={get('q')} onSearch={(q) => update({ q, sort: '' })} onPickCategory={pickCategory} />

      <div className="cats" role="list">
        <button className={`cat ${category ? '' : 'on'}`} onClick={() => pickCategory('')}>
          <span className="cat-icon">✨</span>
          {t('All')}
        </button>
        {meta?.categories.map((c) => (
          <button key={c} className={`cat ${category === c ? 'on' : ''}`} onClick={() => pickCategory(c)}>
            <span className="cat-icon">{CATEGORY_ICONS[c] ?? '📦'}</span>
            {label(c)}
          </button>
        ))}
      </div>

      <div className="locbar">
        <span className="loc-where">
          📍{' '}
          {autoLocate ? (
            t('Finding ads near you...')
          ) : hasPoint ? (
            <>
              {t('Near')} <strong>{placeName || t('you')}</strong>
            </>
          ) : (
            <strong>{t('All of Nepal')}</strong>
          )}
        </span>
        {hasPoint && (
          <select className="radius-select" value={get('radiusKm')} onChange={(e) => setFilter('radiusKm', e.target.value)} aria-label={t('Distance')}>
            {RADII.map((r) => (
              <option key={r || 'any'} value={r}>
                {r ? `${t('Within')} ${r} km` : t('Any distance')}
              </option>
            ))}
          </select>
        )}
        <button className="link loc-change" onClick={() => setPickingPlace(!pickingPlace)}>
          {t('Change')}
        </button>
        {hasPoint && (
          <span className="radius">
            {RADII.map((r) => (
              <button key={r || 'any'} className={`pill ${get('radiusKm') === r ? 'on' : ''}`} onClick={() => setFilter('radiusKm', r)}>
                {r ? `${r} km` : t('Any distance')}
              </button>
            ))}
          </span>
        )}
      </div>

      {pickingPlace && (
        <div className="place-picker">
          <button onClick={() => locateMe()} disabled={locating}>
            {locating ? t('Finding you...') : `🎯 ${t('Use my current location')}`}
          </button>
          <span className="muted">{t('or')}</span>
          <DistrictSelect value="" onChange={pickDistrict} allLabel={t('Pick your district')} />
          {hasPoint && (
            <button className="secondary" onClick={showAllNepal}>
              {t('Show all of Nepal')}
            </button>
          )}
        </div>
      )}

      <div className="resultbar">
        <h1 className="result-title">
          {heading} {data && !autoLocate && <span className="result-count">{data.total}</span>}
        </h1>
        <div className="resultbar-actions">
          <button className={`secondary small ${panelCount || showFilters ? 'active-btn' : ''}`} onClick={() => setShowFilters(!showFilters)} aria-expanded={showFilters}>
            <Icon name="filter" size={16} /> {t('Filters')}
            {panelCount > 0 && <span className="count">{panelCount}</span>}
          </button>
          {hasFilters && (
            <button className="secondary small icon-only bell-btn" onClick={saveSearch} title={t('Save this search')} aria-label={t('Save this search')}>
              <Icon name="bell" size={17} />
            </button>
          )}
          <select value={get('sort') || (hasPoint ? 'nearest' : 'newest')} onChange={(e) => setFilter('sort', e.target.value)} aria-label={t('Sort')}>
            {hasPoint && <option value="nearest">{t('Nearest first')}</option>}
            <option value="newest">{t('Newest')}</option>
            {get('q') && <option value="relevance">{t('Best match')}</option>}
            <option value="price_asc">{t('Price: low to high')}</option>
            <option value="price_desc">{t('Price: high to low')}</option>
          </select>
        </div>
      </div>

      {showFilters && <div className="sheet-backdrop" onClick={() => setShowFilters(false)} />}
      {showFilters && (
        <div className="filters" role="dialog" aria-label={t('Filters')}>
          <span className="grabber" aria-hidden="true" />
          <div className="sheet-head">
            <strong>{t('Filters')}</strong>
            {panelCount > 0 && (
              <button
                className="link reset-link"
                onClick={() => {
                  const keep = {};
                  for (const k of PANEL_KEYS) keep[k] = '';
                  for (const k of params.keys()) if (k.startsWith('attr.')) keep[k] = '';
                  update(keep);
                }}
              >
                {t('Reset')}
              </button>
            )}
            <button className="close-btn" onClick={() => setShowFilters(false)} aria-label={t('Close')}>
              <Icon name="close" />
            </button>
          </div>
          {category && (
            <select value={get('subcategory')} onChange={(e) => setFilter('subcategory', e.target.value)}>
              <option value="">{t('All subcategories')}</option>
              {meta?.categoryTree[category].subcategories.map((s) => (
                <option key={s} value={s}>
                  {label(s)}
                </option>
              ))}
            </select>
          )}
          <label className="flabel">
            {t('Province')}
            <select value={get('province')} onChange={(e) => update({ province: e.target.value, district: '' })}>
              <option value="">{t('All provinces')}</option>
              {meta?.provinces.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
          <label className="flabel">
            {t('District')}
            <DistrictSelect value={get('district')} onChange={(d) => setFilter('district', d)} />
          </label>
          <label className="flabel">
            {t('Min price')}
            <span className="prefix-input">
              <span>Rs.</span>
              <input type="number" min="0" inputMode="numeric" placeholder={t('Any')} value={get('minPrice')} onChange={(e) => setFilter('minPrice', e.target.value)} />
            </span>
          </label>
          <label className="flabel">
            {t('Max price')}
            <span className="prefix-input">
              <span>Rs.</span>
              <input type="number" min="0" inputMode="numeric" placeholder={t('Any')} value={get('maxPrice')} onChange={(e) => setFilter('maxPrice', e.target.value)} />
            </span>
          </label>
          <label className="flabel">
            {t('Condition')}
          <select value={get('condition')} onChange={(e) => setFilter('condition', e.target.value)}>
            <option value="">{t('Any condition')}</option>
            {meta?.conditions.map((c) => (
              <option key={c} value={c}>
                {t(c)}
              </option>
            ))}
          </select>
          </label>
          <label className="flabel">
            {t('Posted')}
          <select value={get('postedWithin')} onChange={(e) => setFilter('postedWithin', e.target.value)}>
            <option value="">{t('Any time')}</option>
            <option value="1">{t('Last 24 hours')}</option>
            <option value="7">{t('Last 7 days')}</option>
            <option value="30">{t('Last 30 days')}</option>
          </select>
          </label>

          {categoryFields.map((f) =>
            f.type === 'number' ? (
              <div className="range" key={f.key}>
                <input type="number" min="0" placeholder={`${f.label} min`} value={get(`attr.${f.key}.min`)} onChange={(e) => setFilter(`attr.${f.key}.min`, e.target.value)} />
                <input type="number" min="0" placeholder={`${f.label} max`} value={get(`attr.${f.key}.max`)} onChange={(e) => setFilter(`attr.${f.key}.max`, e.target.value)} />
              </div>
            ) : f.type === 'select' ? (
              <select key={f.key} value={get(`attr.${f.key}`)} onChange={(e) => setFilter(`attr.${f.key}`, e.target.value)}>
                <option value="">{f.label}: any</option>
                {f.options.map((o) => (
                  <option key={o} value={o}>
                    {label(o)}
                  </option>
                ))}
              </select>
            ) : (
              <input key={f.key} placeholder={f.label} value={get(`attr.${f.key}`)} onChange={(e) => setFilter(`attr.${f.key}`, e.target.value)} />
            )
          )}

          <label className="check inline">
            <input type="checkbox" checked={get('withPhotos') === 'true'} onChange={(e) => setFilter('withPhotos', e.target.checked ? 'true' : '')} />
            {t('With photos only')}
          </label>
          <div className="sheet-foot">
            {panelCount > 0 && (
              <button
                className="secondary"
                onClick={() => {
                  const keep = {};
                  for (const k of PANEL_KEYS) keep[k] = '';
                  for (const k of params.keys()) if (k.startsWith('attr.')) keep[k] = '';
                  update(keep);
                }}
              >
                {t('Reset')}
              </button>
            )}
            <button onClick={() => setShowFilters(false)}>
              {t('Show')} {data ? data.total : ''} {t('ads')}
            </button>
          </div>
        </div>
      )}

      {hasFilters && (panelCount > 0 || category) && (
        <div className="filter-actions">
          {(panelCount > 0 || category) && (
            <button className="link" onClick={() => setParams(hasPoint ? { lat: get('lat'), lng: get('lng') } : {})}>
              {t('Clear filters')}
            </button>
          )}
        </div>
      )}

      {message && <p className="notice">{message}</p>}
      {error && <p className="error">{error}</p>}
      {(autoLocate || (!data && !error)) && (
        <div className="grid">
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="card skeleton" />
          ))}
        </div>
      )}
      {data && !autoLocate && data.items.length === 0 && (
        <div className="empty">
          <p>
            <strong>{t('No ads found.')}</strong>
          </p>
          <p className="muted">
            {get('radiusKm') ? t('Try a bigger distance, or') : t('Try other words or fewer filters, or')}{' '}
            {get('radiusKm') ? (
              <button className="link" onClick={() => setFilter('radiusKm', '')}>
                {t('show any distance')}
              </button>
            ) : (
              <Link to="/post">{t('post the first ad')}</Link>
            )}
          </p>
        </div>
      )}

      {!autoLocate && (
        <div className="grid">
          {data?.items.map((item) => (
            <ListingCard key={item._id} item={item} />
          ))}
        </div>
      )}

      {data && !autoLocate && data.total > 0 && data.total <= 8 && (get('q') || category || panelCount > 0) && (
        <div className="end-note">
          <span>
            {t('That is all for now')}: {data.total} {t('ads')}.
          </span>
          {get('radiusKm') && (
            <button className="secondary small" onClick={() => setFilter('radiusKm', '')}>
              {t('Show any distance')}
            </button>
          )}
          {category && (
            <button className="secondary small" onClick={() => pickCategory('')}>
              {t('Search all categories')}
            </button>
          )}
          <button className="secondary small" onClick={saveSearch}>
            <Icon name="bell" size={16} /> {t('Get alerts for new ads')}
          </button>
        </div>
      )}

      {data && data.pages > 1 && (
        <div className="pager">
          <button className="secondary" disabled={page <= 1} onClick={() => update({ page: page - 1 })}>
            ← {t('Previous')}
          </button>
          <span>
            {data.page} / {data.pages}
          </span>
          <button className="secondary" disabled={page >= data.pages} onClick={() => update({ page: page + 1 })}>
            {t('Next')} →
          </button>
        </div>
      )}

      {recent.length > 0 && !hasFilters && (
        <section className="section">
          <h2>{t('Recently viewed')}</h2>
          <div className="strip">
            {recent.map((r) => (
              <Link key={r._id} to={`/listings/${r._id}`} className="mini">
                {r.images?.[0] ? <img src={imgUrl(r.images[0].url, 200)} alt="" loading="lazy" decoding="async" /> : <div className="noimg" />}
                <span>{r.title}</span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
