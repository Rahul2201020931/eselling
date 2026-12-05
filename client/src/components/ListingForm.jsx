import { useState } from 'react';
import { uploadImage } from '../api.js';
import { imgUrl } from '../format.js';
import { useData } from '../data.jsx';
import { useI18n } from '../i18n.jsx';
import DistrictSelect from './DistrictSelect.jsx';
import { LazyMapPicker } from './LazyMap.jsx';
import Icon from './Icon.jsx';

export const EMPTY_FORM = {
  title: '',
  description: '',
  category: 'electronics',
  subcategory: 'mobile',
  price: '',
  priceType: 'negotiable',
  condition: 'used',
  district: '',
  area: '',
  attributes: {},
  pin: null,
  phoneVisible: false, // hidden unless the seller turns it on
};

// Turn a listing from the API into the flat shape the form fields use.
export function formFromListing(l) {
  return {
    title: l.title,
    description: l.description || '',
    category: l.category,
    subcategory: l.subcategory || 'other',
    price: String(l.price),
    priceType: l.priceType,
    condition: l.condition,
    district: l.location?.district || '',
    area: l.location?.area || '',
    attributes: l.attributes || {},
    pin: l.pin || null,
    phoneVisible: !!l.phoneVisible,
  };
}

// Small tap buttons instead of a dropdown when there are only a few choices.
function Choice({ value, options, onPick, name }) {
  const { label } = useI18n();
  return (
    <div className="choice" role="radiogroup" aria-label={name}>
      {options.map((o) => (
        <button type="button" key={o} role="radio" aria-checked={value === o} className={value === o ? 'on' : ''} onClick={() => onPick(value === o ? '' : o)}>
          {label(o)}
        </button>
      ))}
    </div>
  );
}

// The form used for both posting a new ad and editing an existing one.
// onSubmit gets the finished payload and should throw if saving fails.
export default function ListingForm({ initial = EMPTY_FORM, initialImages = [], submitLabel, onSubmit }) {
  const { meta } = useData();
  const { t, label } = useI18n();
  const [form, setForm] = useState(initial);
  const [images, setImages] = useState(initialImages);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const tree = meta?.categoryTree;
  const fields = tree?.[form.category]?.fields ?? [];

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const setAttr = (key, value) => setForm({ ...form, attributes: { ...form.attributes, [key]: value } });

  // Changing the category resets what depends on it.
  const changeCategory = (e) => {
    const category = e.target.value;
    setForm({ ...form, category, subcategory: tree?.[category]?.subcategories[0] ?? 'other', attributes: {} });
  };

  const onFiles = async (e) => {
    setError('');
    setBusy(true);
    try {
      // Upload in parallel: several photos finish in about the time of one.
      const files = [...e.target.files].slice(0, 8 - images.length);
      const uploaded = await Promise.all(files.map((file) => uploadImage(file)));
      setImages([...images, ...uploaded]);
    } catch (err) {
      setError(err.message);
    } finally {
      e.target.value = '';
      setBusy(false);
    }
  };

  const removeImage = (url) => setImages(images.filter((img) => img.url !== url));
  // The first photo is the cover, so any photo can be made first.
  const makeCover = (url) => setImages([images.find((i) => i.url === url), ...images.filter((i) => i.url !== url)]);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await onSubmit({
        title: form.title,
        description: form.description,
        category: form.category,
        subcategory: form.subcategory,
        price: form.price,
        priceType: form.priceType,
        condition: form.condition,
        images,
        location: { district: form.district, area: form.area || undefined },
        attributes: form.attributes,
        pin: form.pin,
        phoneVisible: form.phoneVisible,
      });
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  // What is still missing, shown as a checklist so the seller knows how far they are.
  const checklist = [
    { label: t('Photos'), done: images.length > 0, required: false },
    { label: t('Title'), done: form.title.trim().length >= 3, required: true },
    { label: t('Price'), done: form.price !== '', required: true },
    { label: t('District'), done: !!form.district, required: true },
    { label: t('Description'), done: form.description.trim().length >= 20, required: false },
  ];
  const missingList = checklist.filter((c) => c.required && !c.done);
  const missing = missingList.length;
  const missingText = missingList.map((c) => c.label.toLowerCase()).join(', ');
  const fieldIds = { [t('Title')]: 'f-title', [t('Price')]: 'f-price', [t('District')]: 'f-district' };
  const goToMissing = () => {
    const el = document.getElementById(fieldIds[missingList[0]?.label]);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.focus({ preventScroll: true });
    }
  };

  return (
    <div className="post-layout">
      <form className="form post-form" id="listing-form" onSubmit={submit}>
        <section className="form-card">
          <h2>{t('Photos')}</h2>
          <p className="muted small-text">{t('Ads with clear photos sell much faster. The first photo is the cover.')}</p>
          <div className="photo-grid">
            {images.map((img, i) => (
              <div className="thumb" key={img.url}>
                <img src={imgUrl(img.url, 200)} alt="" />
                {i === 0 ? (
                  <span className="thumb-cover">{t('Cover')}</span>
                ) : (
                  <button type="button" className="thumb-cover link" onClick={() => makeCover(img.url)}>
                    {t('Make cover')}
                  </button>
                )}
                <button type="button" className="thumb-remove" onClick={() => removeImage(img.url)} aria-label={t('Remove photo')}>
                  ×
                </button>
              </div>
            ))}
            {images.length < 8 && (
              <label className={`photo-add ${busy ? 'busy' : ''} ${images.length === 0 ? 'wide' : ''}`}>
                <input type="file" accept="image/*" multiple onChange={onFiles} disabled={busy} hidden />
                <Icon name="camera" size={images.length === 0 ? 30 : 26} />
                <span className="photo-add-title">{busy ? t('Uploading...') : images.length ? t('Add more') : t('Tap to add photos')}</span>
                <small>{images.length === 0 ? t('Up to 8 photos. JPG or PNG.') : `${images.length} / 8`}</small>
              </label>
            )}
            {images.length > 0 &&
              Array.from({ length: Math.max(0, 7 - images.length) }, (_, i) => <span key={i} className="photo-slot" aria-hidden="true" />)}
          </div>
        </section>

        <section className="form-card">
          <h2>{t('What are you selling?')}</h2>
          <label>
            {t('Title')} <span className="req">*</span>
            <input id="f-title" value={form.title} onChange={set('title')} required minLength={3} maxLength={120} placeholder={t('e.g. iPhone 13, 128GB, battery 89%')} />
            <small className="hint">{form.title.length} / 120</small>
          </label>
          <div className="row2">
            <label>
              {t('Category')} <span className="req">*</span>
              <select value={form.category} onChange={changeCategory}>
                {meta?.categories.map((c) => (
                  <option key={c} value={c}>
                    {label(c)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t('Subcategory')} <span className="req">*</span>
              <select value={form.subcategory} onChange={set('subcategory')}>
                {tree?.[form.category]?.subcategories.map((s) => (
                  <option key={s} value={s}>
                    {label(s)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="field">
            <span className="field-title">{t('Condition')}</span>
            <Choice name={t('Condition')} value={form.condition} options={meta?.conditions ?? []} onPick={(v) => v && setForm({ ...form, condition: v })} />
          </div>
        </section>

        {fields.length > 0 && (
          <section className="form-card">
            <h2>{t('Details')}</h2>
            <p className="muted small-text">{t('Optional, but buyers filter by these.')}</p>
            <div className="row2">
              {fields.map((f) =>
                f.type === 'select' && f.options.length <= 3 ? (
                  <div className="field" key={f.key}>
                    <span className="field-title">{f.label}</span>
                    <Choice name={f.label} value={form.attributes[f.key] ?? ''} options={f.options} onPick={(v) => setAttr(f.key, v)} />
                  </div>
                ) : (
                  <label key={f.key}>
                    {f.label}
                    {f.type === 'select' ? (
                      <select value={form.attributes[f.key] ?? ''} onChange={(e) => setAttr(f.key, e.target.value)}>
                        <option value="">{t('Choose...')}</option>
                        {f.options.map((o) => (
                          <option key={o} value={o}>
                            {label(o)}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type={f.type === 'number' ? 'number' : 'text'}
                        inputMode={f.type === 'number' ? 'numeric' : undefined}
                        min={f.type === 'number' ? 0 : undefined}
                        value={form.attributes[f.key] ?? ''}
                        onChange={(e) => setAttr(f.key, e.target.value)}
                        maxLength={f.type === 'text' ? 100 : undefined}
                      />
                    )}
                  </label>
                )
              )}
            </div>
          </section>
        )}

        <section className="form-card">
          <h2>{t('Price')}</h2>
          <label>
            {t('Price')} <span className="req">*</span>
            <span className="prefix-input">
              <span>Rs.</span>
              <input id="f-price" type="number" inputMode="numeric" min="0" value={form.price} onChange={set('price')} required placeholder="0" />
            </span>
          </label>
          <label className="switch">
            <input type="checkbox" checked={form.priceType === 'negotiable'} onChange={(e) => setForm({ ...form, priceType: e.target.checked ? 'negotiable' : 'fixed' })} />
            <span className="switch-ui" aria-hidden="true" />
            {t('Price is negotiable')}
          </label>
        </section>

        <section className="form-card">
          <h2>{t('Location')}</h2>
          <div className="row2">
            <label>
              {t('District')} <span className="req">*</span>
              <span id="f-district" tabIndex={-1} className="block-span">
                <DistrictSelect value={form.district} onChange={(district) => setForm({ ...form, district })} allLabel={t('Select a district')} required />
              </span>
            </label>
            <label>
              {t('Area / tole')}
              <input value={form.area} onChange={set('area')} maxLength={100} placeholder={t('e.g. Baneshwor')} />
            </label>
          </div>
          <details className="map-details" open={!!form.pin}>
            <summary>{t('Pin it on the map (optional)')}</summary>
            <p className="muted small-text">{t('The pin is rounded to about 100 m, so your exact door is not shown.')}</p>
            <LazyMapPicker value={form.pin} onChange={(pin) => setForm({ ...form, pin })} />
          </details>
        </section>

        <section className="form-card">
          <h2>{t('Description')}</h2>
          <label>
            <span className="sr-only">{t('Description')}</span>
            <textarea rows={5} value={form.description} onChange={set('description')} maxLength={4000} placeholder={t('Condition, age, why you are selling, what is included...')} />
            <small className="hint">{form.description.length} / 4000</small>
          </label>
          <label className="switch">
            <input type="checkbox" checked={form.phoneVisible} onChange={(e) => setForm({ ...form, phoneVisible: e.target.checked })} />
            <span className="switch-ui" aria-hidden="true" />
            {t('Show my phone number on this ad')}
          </label>
          <p className="muted small-text">
            {form.phoneVisible
              ? t('Logged-in buyers can see your number on this ad.')
              : `🔒 ${t('Hidden. Buyers message you in chat and can ask for your number; you decide whether to share it.')}`}
          </p>
        </section>

        {error && <p className="error">{error}</p>}
        <div className="submit-bar">
          {missing > 0 && (
            <button type="button" className="link missing-link" onClick={goToMissing}>
              {t('Still needed')}: {missingText}
            </button>
          )}
          <button type="submit" className="sell block" disabled={busy || missing > 0}>
            {busy ? t('Please wait...') : submitLabel}
          </button>
        </div>
      </form>

      <aside className="post-side">
        <div className="post-tips">
          <h2>{t('Your ad')}</h2>
          <ul className="checklist">
            {checklist.map((c) => (
              <li key={c.label} className={c.done ? 'done' : ''}>
                <span className="tick">{c.done ? <Icon name="check" size={14} strokeWidth={3} /> : null}</span>
                {c.label}
                {!c.required && <small className="muted"> {t('(recommended)')}</small>}
              </li>
            ))}
          </ul>
          <p className="progress-line">
            <span className="progress">
              <span style={{ width: `${((3 - missing) / 3) * 100}%` }} />
            </span>
            {3 - missing} / 3 {t('required done')}
          </p>
          {missing > 0 && (
            <button type="button" className="link missing-link" onClick={goToMissing}>
              {t('Still needed')}: {missingText}
            </button>
          )}
          <button type="submit" form="listing-form" className="sell block" disabled={busy || missing > 0}>
            {busy ? t('Please wait...') : submitLabel}
          </button>
          <p className="muted small-text">{t('Ads stay live for 9 days. You can renew them for free.')}</p>
        </div>
        <div className="post-tips">
          <h2>
            <Icon name="bulb" size={18} /> {t('Tips for a quick sale')}
          </h2>
          <ul className="tips">
            <li>{t('Use daylight and show the item from several sides.')}</li>
            <li>{t('Put brand, model and size in the title.')}</li>
            <li>{t('Check similar ads and set a fair price.')}</li>
            <li>{t('Never send anything before you are paid in person.')}</li>
          </ul>
        </div>
      </aside>
    </div>
  );
}
