import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, uploadImage } from '../api.js';
import { useAuth } from '../auth.jsx';
import { useI18n } from '../i18n.jsx';
import Avatar from '../components/Avatar.jsx';
import DistrictSelect from '../components/DistrictSelect.jsx';
import Stars from '../components/Stars.jsx';

const BIO_MAX = 300;

export default function Profile() {
  const { user, setUser, logout } = useAuth();
  const navigate = useNavigate();
  const { t } = useI18n();
  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone || '');
  const [district, setDistrict] = useState(user.district || '');
  const [bio, setBio] = useState(user.bio || '');
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const [stats, setStats] = useState(null);
  const [blocked, setBlocked] = useState([]);
  const fileRef = useRef(null);

  const loadBlocked = useCallback(() => api.get('/users/blocked/list').then((d) => setBlocked(d.items)).catch(() => {}), []);
  useEffect(() => {
    loadBlocked();
    api.get(`/users/${user.id}`).then(setStats).catch(() => {});
  }, [loadBlocked, user.id]);

  const save = async (e) => {
    e.preventDefault();
    setMessage('');
    setSaving(true);
    try {
      const body = { name, district, bio };
      if (phone) body.phone = phone;
      setUser(await api.patch('/auth/me', body));
      setMessage(t('Saved'));
      setEditing(false);
    } catch (err) {
      setMessage(err.message);
    } finally {
      setSaving(false);
    }
  };

  const startEdit = () => {
    setName(user.name);
    setPhone(user.phone || '');
    setDistrict(user.district || '');
    setBio(user.bio || '');
    setMessage('');
    setEditing(true);
  };
  const changed =
    name !== user.name || phone !== (user.phone || '') || district !== (user.district || '') || bio !== (user.bio || '');

  const changePhoto = async (file) => {
    if (!file) return;
    setPhotoError('');
    if (!file.type.startsWith('image/')) return setPhotoError(t('Pick a photo'));
    if (file.size > 10 * 1024 * 1024) return setPhotoError(t('The photo is too big (max 10 MB)'));
    setPhotoBusy(true);
    try {
      const { url } = await uploadImage(file, { maxSide: 600 });
      setUser(await api.patch('/auth/me', { avatar: url }));
    } catch (err) {
      setPhotoError(err.message);
    } finally {
      setPhotoBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const removePhoto = async () => {
    setPhotoBusy(true);
    try {
      setUser(await api.patch('/auth/me', { avatar: '' }));
    } catch (err) {
      setPhotoError(err.message);
    } finally {
      setPhotoBusy(false);
    }
  };

  // How complete the profile is. Buyers trust sellers with a photo, phone and a short bio.
  const steps = [
    { label: t('Profile photo'), done: !!user.avatar },
    { label: t('Phone number'), done: !!user.phone },
    { label: t('District'), done: !!user.district },
    { label: t('About you'), done: !!user.bio },
    { label: t('Email'), done: !!user.email },
  ];
  const doneCount = steps.filter((s) => s.done).length;
  const percent = Math.round((doneCount / steps.length) * 100);

  const loginMethods = [user.providers?.google && 'Google', user.providers?.facebook && 'Facebook'].filter(Boolean);
  if (!loginMethods.length || user.email) loginMethods.unshift(t('Email'));
  const memberSince = user.createdAt ? new Date(user.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : null;

  return (
    <div className="account">
      <section className="account-card account-head">
        <div className="account-photo">
          <Avatar name={user.name} src={user.avatar} size="huge" />
          {photoBusy && <span className="account-photo-busy" aria-live="polite">{t('Uploading...')}</span>}
        </div>
        <div className="account-head-main">
          <h1>{user.name}</h1>
          <p className="muted">
            {user.district && <>📍 {user.district} · </>}
            {memberSince && (
              <>
                {t('Member since')} {memberSince}
              </>
            )}
          </p>
          <div className="badges">
            {stats?.trusted && <span className="badge trusted">✓ {t('Trusted seller')}</span>}
            {user.phone && <span className="badge">✓ {t('Phone added')}</span>}
            {user.email && <span className="badge">✓ {t('Email added')}</span>}
            {user.providers?.google && <span className="badge">Google</span>}
            {user.providers?.facebook && <span className="badge">Facebook</span>}
            {user.role === 'admin' && <span className="badge">{t('Admin')}</span>}
          </div>
          <div className="account-photo-actions">
            <button type="button" className="secondary small" onClick={() => fileRef.current?.click()} disabled={photoBusy}>
              {user.avatar ? t('Change photo') : t('Add a photo')}
            </button>
            {user.avatar && (
              <button type="button" className="link small" onClick={removePhoto} disabled={photoBusy}>
                {t('Remove photo')}
              </button>
            )}
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => changePhoto(e.target.files?.[0])} />
          </div>
          {photoError && <p className="notice error">{photoError}</p>}
        </div>
      </section>

      <section className="account-stats">
        <Link to="/my-ads" className="stat">
          <strong>{stats ? stats.activeAds : '–'}</strong>
          <span>{t('Active ads')}</span>
        </Link>
        <Link to="/my-ads" className="stat">
          <strong>{stats ? stats.soldAds : '–'}</strong>
          <span>{t('Sold ads')}</span>
        </Link>
        <Link to={`/u/${user.id}`} className="stat">
          <strong>{stats?.avgRating ?? '–'}</strong>
          <span>{stats?.reviewCount ? <Stars value={stats.avgRating} /> : t('No ratings yet')}</span>
        </Link>
        <Link to={`/u/${user.id}`} className="stat">
          <strong>{stats ? stats.reviewCount : '–'}</strong>
          <span>{t('Reviews')}</span>
        </Link>
      </section>

      {percent < 100 && (
        <section className="account-card">
          <div className="progress-head">
            <h2>{t('Complete your profile')}</h2>
            <strong>{percent}%</strong>
          </div>
          <div className="progress" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
            <span style={{ width: `${percent}%` }} />
          </div>
          <p className="muted small-text">{t('Buyers reply faster to sellers with a photo, phone number and a short introduction.')}</p>
          <ul className="checklist">
            {steps.map((s) => (
              <li key={s.label} className={s.done ? 'done' : ''}>
                {s.done ? '✓' : '○'} {s.label}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="account-card">
        <div className="card-head">
          <h2>{t('Personal details')}</h2>
          {!editing && (
            <button type="button" className="secondary small" onClick={startEdit}>
              {t('Edit')}
            </button>
          )}
        </div>
        {editing ? (
          <form className="form" onSubmit={save}>
            <label>
              {t('Name')}
              <input value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={80} />
            </label>
            <label>
              {t('Phone number')}
              <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="98XXXXXXXX" inputMode="tel" />
            </label>
            <p className="muted small-text">Shown only to logged-in users, and only on ads where you keep "Show my phone number" ticked. Buyers can always reach you by chat.</p>
            <label>
              {t('District')}
              <DistrictSelect value={district} onChange={setDistrict} allLabel={t('Choose your district')} />
            </label>
            <label>
              {t('About you')}
              <textarea
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value.slice(0, BIO_MAX))}
                maxLength={BIO_MAX}
                placeholder={t('For example: I sell phones and laptops in Kathmandu. Meet-ups near New Road.')}
              />
              <small className="muted">
                {bio.length}/{BIO_MAX} · {t('Shown on your public profile')}
              </small>
            </label>
            {message && <p className="notice error">{message}</p>}
            <div className="form-actions">
              <button type="submit" disabled={saving || !changed}>
                {saving ? t('Saving...') : t('Save')}
              </button>
              <button type="button" className="secondary" onClick={() => setEditing(false)} disabled={saving}>
                {t('Cancel')}
              </button>
            </div>
          </form>
        ) : (
          <>
            <dl className="account-info">
              <dt>{t('Name')}</dt>
              <dd>{user.name}</dd>
              <dt>{t('Phone number')}</dt>
              <dd>{user.phone || <span className="muted">{t('Not added')}</span>}</dd>
              <dt>{t('District')}</dt>
              <dd>{user.district || <span className="muted">{t('Not added')}</span>}</dd>
              <dt>{t('About you')}</dt>
              <dd className="profile-bio">{user.bio || <span className="muted">{t('Not added')}</span>}</dd>
            </dl>
            {message && <p className="notice">{message}</p>}
          </>
        )}
      </section>

      <section className="account-card">
        <h2>{t('Account')}</h2>
        <dl className="account-info">
          <dt>{t('Email')}</dt>
          <dd>{user.email || <span className="muted">not provided by your login method</span>}</dd>
          <dt>{t('Logged in with')}</dt>
          <dd>{loginMethods.join(', ')}</dd>
          {memberSince && (
            <>
              <dt>{t('Member since')}</dt>
              <dd>{memberSince}</dd>
            </>
          )}
        </dl>
        <div className="account-links">
          <Link to={`/u/${user.id}`}>{t('See how your public profile looks')} →</Link>
          <Link to="/my-ads">{t('My ads')} →</Link>
          <Link to="/chats">{t('Chats')} →</Link>
          <Link to="/notifications">{t('Notifications')} →</Link>
          {user.role === 'admin' && <Link to="/admin">{t('Admin')} →</Link>}
        </div>
      </section>

      {blocked.length > 0 && (
        <section className="account-card">
          <h2>{t('Blocked people')}</h2>
          {blocked.map((b) => (
            <div key={b._id} className="saved-row">
              <span className="blocked-person">
                <Avatar name={b.name} src={b.avatar} size="small" />
                {b.name}
              </span>
              <button
                className="secondary small"
                onClick={async () => {
                  await api.del(`/users/${b._id}/block`);
                  loadBlocked();
                }}
              >
                {t('Unblock')}
              </button>
            </div>
          ))}
        </section>
      )}

      <button
        type="button"
        className="secondary logout-btn"
        onClick={async () => {
          await logout();
          navigate('/');
        }}
      >
        {t('Log out')}
      </button>
    </div>
  );
}
