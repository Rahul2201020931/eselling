import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, uploadImage } from '../api.js';
import { useAuth } from '../auth.jsx';
import { useData } from '../data.jsx';
import { useI18n } from '../i18n.jsx';
import Avatar from '../components/Avatar.jsx';
import DistrictSelect from '../components/DistrictSelect.jsx';
import Icon from '../components/Icon.jsx';

const BIO_MAX = 300;

// One row in a settings list: icon, label, optional value or count, and an arrow.
function Row({ to, icon, label, value, onClick, danger }) {
  const body = (
    <>
      <Icon name={icon} size={19} className="row-icon" />
      <span className="row-label">{label}</span>
      {value !== undefined && value !== null && <span className="row-value">{value}</span>}
      {!danger && <Icon name="right" size={16} className="row-chev" />}
    </>
  );
  const cls = `list-row ${danger ? 'row-danger' : ''}`;
  return to ? (
    <Link to={to} className={cls}>
      {body}
    </Link>
  ) : (
    <button type="button" className={cls} onClick={onClick}>
      {body}
    </button>
  );
}

export default function Profile() {
  const { user, setUser, logout } = useAuth();
  const { unreadChats, unreadNotifs } = useData();
  const navigate = useNavigate();
  const { t } = useI18n();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone || '');
  const [district, setDistrict] = useState(user.district || '');
  const [bio, setBio] = useState(user.bio || '');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [stats, setStats] = useState(null);
  const [blocked, setBlocked] = useState([]);
  const [showBlocked, setShowBlocked] = useState(false);
  const fileRef = useRef(null);

  const loadBlocked = useCallback(() => api.get('/users/blocked/list').then((d) => setBlocked(d.items)).catch(() => {}), []);
  useEffect(() => {
    loadBlocked();
    api.get(`/users/${user.id}`).then(setStats).catch(() => {});
  }, [loadBlocked, user.id]);

  const startEdit = () => {
    setName(user.name);
    setPhone(user.phone || '');
    setDistrict(user.district || '');
    setBio(user.bio || '');
    setMessage('');
    setError('');
    setEditing(true);
  };
  const changed =
    name !== user.name || phone !== (user.phone || '') || district !== (user.district || '') || bio !== (user.bio || '');

  const save = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const body = { name, district, bio };
      if (phone) body.phone = phone;
      setUser(await api.patch('/auth/me', body));
      setMessage(t('Saved'));
      setEditing(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const changePhoto = async (file) => {
    if (!file) return;
    setError('');
    if (!file.type.startsWith('image/')) return setError(t('Pick a photo'));
    if (file.size > 10 * 1024 * 1024) return setError(t('The photo is too big (max 10 MB)'));
    setPhotoBusy(true);
    try {
      const { url } = await uploadImage(file, { maxSide: 600 });
      setUser(await api.patch('/auth/me', { avatar: url }));
    } catch (err) {
      setError(err.message);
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
      setError(err.message);
    } finally {
      setPhotoBusy(false);
    }
  };

  // What is still missing, as one short line instead of a checklist.
  const missing = [
    !user.avatar && t('photo'),
    !user.phone && t('phone'),
    !user.district && t('district'),
    !user.bio && t('about you'),
  ].filter(Boolean);
  const percent = Math.round(((4 - missing.length) / 4) * 100);

  const memberSince = user.createdAt ? new Date(user.createdAt).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }) : null;
  const loginWith = [user.email && t('Email'), user.providers?.google && 'Google', user.providers?.facebook && 'Facebook'].filter(Boolean).join(', ');
  const notSet = <span className="muted">{t('Not added')}</span>;

  return (
    <div className="account">
      {/* Who you are */}
      <header className="acc-head">
        <div className="acc-photo">
          <Avatar name={user.name} src={user.avatar} size="huge" />
          <button
            type="button"
            className="acc-photo-btn"
            onClick={() => fileRef.current?.click()}
            disabled={photoBusy}
            aria-label={user.avatar ? t('Change photo') : t('Add a photo')}
            title={user.avatar ? t('Change photo') : t('Add a photo')}
          >
            {photoBusy ? '…' : <Icon name="camera" size={16} />}
          </button>
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => changePhoto(e.target.files?.[0])} />
        </div>
        <h1>{user.name}</h1>
        <p className="muted">
          {[user.district, memberSince && `${t('Member since')} ${memberSince}`].filter(Boolean).join(' · ')}
        </p>
        {stats?.trusted && <span className="badge trusted">✓ {t('Trusted seller')}</span>}
        <Link to={`/u/${user.id}`} className="acc-public">
          {t('View public profile')}
        </Link>
      </header>

      {/* Numbers at a glance */}
      <div className="acc-stats">
        <Link to="/my-ads">
          <strong>{stats ? stats.activeAds : '–'}</strong>
          <span>{t('Active')}</span>
        </Link>
        <Link to="/my-ads">
          <strong>{stats ? stats.soldAds : '–'}</strong>
          <span>{t('Sold')}</span>
        </Link>
        <Link to={`/u/${user.id}`}>
          <strong>{stats?.avgRating ? `★ ${stats.avgRating}` : '–'}</strong>
          <span>
            {stats?.reviewCount ?? 0} {t('Reviews').toLowerCase()}
          </span>
        </Link>
      </div>

      {missing.length > 0 && !editing && (
        <button type="button" className="acc-complete" onClick={startEdit}>
          <span className="acc-complete-text">
            <strong>
              {t('Complete your profile')} · {percent}%
            </strong>
            <small>
              {t('Add')}: {missing.join(', ')}
            </small>
          </span>
          <span className="progress">
            <span style={{ width: `${percent}%` }} />
          </span>
        </button>
      )}

      {error && <p className="notice error">{error}</p>}
      {message && !editing && <p className="notice">{message}</p>}

      {/* Personal details */}
      <section className="acc-section">
        <div className="acc-section-head">
          <h2>{t('Personal details')}</h2>
          {!editing && (
            <button type="button" className="link" onClick={startEdit}>
              {t('Edit')}
            </button>
          )}
        </div>

        {editing ? (
          <form className="form acc-form" onSubmit={save}>
            <label>
              {t('Name')}
              <input value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={80} />
            </label>
            <label>
              {t('Phone number')}
              <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="98XXXXXXXX" inputMode="tel" />
              <small className="muted">🔒 {t('Hidden by default. Turn on "Show my phone number" on an ad to show it there, or share it with a buyer in chat.')}</small>
            </label>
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
                {bio.length}/{BIO_MAX}
              </small>
            </label>
            {user.avatar && (
              <button type="button" className="link danger-text acc-remove-photo" onClick={removePhoto} disabled={photoBusy}>
                {t('Remove photo')}
              </button>
            )}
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
          <dl className="acc-details">
            <div>
              <dt>{t('Phone number')}</dt>
              <dd>{user.phone || notSet}</dd>
            </div>
            <div>
              <dt>{t('Email')}</dt>
              <dd>{user.email || notSet}</dd>
            </div>
            <div>
              <dt>{t('District')}</dt>
              <dd>{user.district || notSet}</dd>
            </div>
            <div>
              <dt>{t('About you')}</dt>
              <dd className="acc-bio">{user.bio || notSet}</dd>
            </div>
            {loginWith && (
              <div>
                <dt>{t('Logged in with')}</dt>
                <dd>{loginWith}</dd>
              </div>
            )}
          </dl>
        )}
      </section>

      {/* Shortcuts */}
      <nav className="acc-section acc-list">
        <Row to="/my-ads" icon="list" label={t('My ads')} />
        <Row to="/chats" icon="chat" label={t('Chats')} value={unreadChats > 0 ? <span className="count">{unreadChats}</span> : null} />
        <Row to="/notifications" icon="bell" label={t('Notifications')} value={unreadNotifs > 0 ? <span className="count">{unreadNotifs}</span> : null} />
        {blocked.length > 0 && (
          <Row icon="shield" label={t('Blocked people')} value={blocked.length} onClick={() => setShowBlocked(!showBlocked)} />
        )}
        {showBlocked &&
          blocked.map((b) => (
            <div key={b._id} className="list-row sub">
              <Avatar name={b.name} src={b.avatar} size="small" />
              <span className="row-label">{b.name}</span>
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
        {user.role === 'admin' && <Row to="/admin" icon="flag" label={t('Admin')} />}
        <Row to="/info/help" icon="bulb" label={t('Help')} />
      </nav>

      <nav className="acc-section acc-list">
        <Row
          icon="back"
          label={t('Log out')}
          danger
          onClick={async () => {
            await logout();
            navigate('/');
          }}
        />
      </nav>
    </div>
  );
}
