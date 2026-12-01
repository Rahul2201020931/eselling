import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import Icon from '../components/Icon.jsx';

// Google's four-colour G, as Google's sign-in button guidelines ask for.
const GoogleG = () => (
  <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.5l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.6 5.4 2.6 13.2l7.8 6.1C12.3 13.5 17.6 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.8c4.3-4 6.9-9.9 6.9-17.2z" />
    <path fill="#FBBC05" d="M10.4 28.7A14.4 14.4 0 0 1 9.5 24c0-1.6.3-3.2.8-4.7l-7.8-6.1A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.8l7.8-6.1z" />
    <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.8c-2.1 1.4-4.8 2.3-8.5 2.3-6.4 0-11.7-4-13.6-9.7l-7.8 6.1C6.6 42.6 14.6 48 24 48z" />
  </svg>
);
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { useI18n } from '../i18n.jsx';

export default function Login() {
  const { setUser } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [providers, setProviders] = useState({});
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState(
    params.get('error') === 'banned' ? 'This account is banned' : params.get('error') ? 'Social login failed. Please try again.' : ''
  );

  useEffect(() => {
    api.get('/auth/providers').then(setProviders).catch(() => {});
  }, []);

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const body = mode === 'login' ? { email: form.email, password: form.password } : form;
      setUser(await api.post(`/auth/${mode}`, body));
      navigate('/');
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="auth-wrap">
      <aside className="auth-side">
        <span className="logo-mark big side-logo" aria-hidden="true">
          e
        </span>
        <h2>{t('Buy and sell near you, anywhere in Nepal')}</h2>
        <ul>
          <li>
            <Icon name="pin" /> {t('See ads closest to you first')}
          </li>
          <li>
            <Icon name="chat" /> {t('Chat with sellers instantly, no phone number needed')}
          </li>
          <li>
            <Icon name="tag" /> {t('Post ads for free in 2 minutes')}
          </li>
          <li>
            <Icon name="shield" /> {t('Scam warnings and safety tips built in')}
          </li>
        </ul>
      </aside>
      <div className="auth-card">
        <h1>{mode === 'login' ? t('Log in to Eselling') : t('Create your free account')}</h1>
        <p className="muted auth-sub">{t('Chat with sellers, save ads and post for free.')}</p>

        {/* Plain links, because the browser must leave the page for the provider's login screen. */}
        {providers.google && (
          <a className="button social google" href="/api/auth/google">
            <GoogleG />
            {t('Continue with Google')}
          </a>
        )}
        {providers.facebook && (
          <a className="button social facebook" href="/api/auth/facebook">
            {t('Continue with Facebook')}
          </a>
        )}
        {(providers.google || providers.facebook) && (
          <div className="or">
            <span>{t('or with email')}</span>
          </div>
        )}

        <form onSubmit={submit}>
          {mode === 'register' && (
            <label>
              {t('Name')}
              <input value={form.name} onChange={set('name')} required minLength={2} autoComplete="name" placeholder={t('e.g. Sita Gurung')} />
            </label>
          )}
          <label>
            {t('Email')}
            <input type="email" value={form.email} onChange={set('email')} required autoComplete="email" inputMode="email" placeholder="you@example.com" />
          </label>
          <label>
            <span className="label-row">
              {t('Password')}
              {mode === 'login' && (
                <Link to="/info/contact" className="small-text">
                  {t('Forgot password?')}
                </Link>
              )}
            </span>
            <span className="pw-wrap">
            <input
              type={showPw ? 'text' : 'password'}
              value={form.password}
              onChange={set('password')}
              required
              minLength={mode === 'register' ? 8 : 1}
              autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
              placeholder={mode === 'register' ? t('At least 8 characters') : t('Your password')}
            />
              <button type="button" className="pw-toggle" onClick={() => setShowPw(!showPw)} aria-label={showPw ? t('Hide password') : t('Show password')}>
                <Icon name={showPw ? 'eyeOff' : 'eye'} size={18} />
              </button>
            </span>
          </label>
          {error && <p className="error">{error}</p>}
          <button type="submit" className="block">
            {mode === 'login' ? t('Log in') : t('Sign up')}
          </button>
        </form>

        <p className="muted small-text auth-terms">
          {t('By continuing you agree to our')} <Link to="/info/terms">{t('Terms')}</Link> {t('and')} <Link to="/info/privacy">{t('Privacy policy')}</Link>.
        </p>
        <p className="auth-switch">
          {mode === 'login' ? t('New to Eselling?') : t('Already have an account?')}{' '}
          <button className="link" onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>
            {mode === 'login' ? t('Create an account') : t('Log in')}
          </button>
        </p>
      </div>
    </div>
  );
}
