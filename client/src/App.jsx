import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from './auth.jsx';
import { useData } from './data.jsx';
import { useI18n } from './i18n.jsx';
import Home from './pages/Home.jsx';

// Every page except Home is downloaded only when it is first opened, so the first
// screen loads less JavaScript. Ad pages are fetched early because people open them most.
const loadListingDetail = () => import('./pages/ListingDetail.jsx');
const ListingDetail = lazy(loadListingDetail);
const PostAd = lazy(() => import('./pages/PostAd.jsx'));
const Login = lazy(() => import('./pages/Login.jsx'));
const Profile = lazy(() => import('./pages/Profile.jsx'));
const MyAds = lazy(() => import('./pages/MyAds.jsx'));
const Admin = lazy(() => import('./pages/Admin.jsx'));
const EditAd = lazy(() => import('./pages/EditAd.jsx'));
const Chats = lazy(() => import('./pages/Chats.jsx'));
const Notifications = lazy(() => import('./pages/Notifications.jsx'));
const SellerProfile = lazy(() => import('./pages/SellerProfile.jsx'));
const Info = lazy(() => import('./pages/Info.jsx'));

// After the first screen has loaded, quietly fetch the ad page in the background.
if (typeof window !== 'undefined') {
  const idle = window.requestIdleCallback || ((cb) => setTimeout(cb, 1500));
  window.addEventListener('load', () => idle(() => loadListingDetail().catch(() => {})), { once: true });
}
import Icon from './components/Icon.jsx';
import Avatar from './components/Avatar.jsx';

// Name, avatar and the account links in one small menu, so Log out is not a top-level link.
function AccountMenu() {
  const { user, logout } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    const close = (e) => !ref.current?.contains(e.target) && setOpen(false);
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, []);
  return (
    <span className="menu-wrap" ref={ref}>
      <button className="account-btn" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={t('Account')}>
        <Avatar name={user.name} src={user.avatar} size="small" />
        {user.name.split(' ')[0]} ▾
      </button>
      {open && (
        <div className="menu" role="menu" onClick={() => setOpen(false)}>
          <Link to="/profile" role="menuitem">
            {t('Profile')}
          </Link>
          <Link to="/my-ads" role="menuitem">
            {t('My ads')}
          </Link>
          <Link to="/notifications" role="menuitem">
            {t('Notifications')}
          </Link>
          <button
            role="menuitem"
            onClick={async () => {
              await logout();
              navigate('/');
            }}
          >
            {t('Log out')}
          </button>
        </div>
      )}
    </span>
  );
}

function Header() {
  const { user, logout } = useAuth();
  const { unreadChats, unreadNotifs } = useData();
  const { t, lang, setLang } = useI18n();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  return (
    <header className="header">
      <Link to="/" className="logo">
        <span className="logo-mark">e</span>Eselling
      </Link>
      <nav>
        <button className="secondary small lang" onClick={() => setLang(lang === 'en' ? 'ne' : 'en')} title="Language / भाषा">
          {lang === 'en' ? 'नेपाली' : 'English'}
        </button>
        {user && (
          <Link to="/notifications" className="with-count bell" aria-label={t('Notifications')}>
            <Icon name="bell" size={21} />
            {unreadNotifs > 0 && <span className="count">{unreadNotifs}</span>}
          </Link>
        )}
        {/* On phones these move to the tab bar at the bottom */}
        <span className="desktop-nav">
          {user ? (
            <>
              {user.role === 'admin' && <Link to="/admin">{t('Admin')}</Link>}
              <Link to="/chats" className="with-count">
                {t('Chats')}
                {unreadChats > 0 && <span className="count">{unreadChats}</span>}
              </Link>
              <Link to="/my-ads">{t('My ads')}</Link>
              <AccountMenu />
            </>
          ) : (
            pathname !== '/login' && (
              <Link to="/login" className="button secondary small outline">
                {t('Log in')}
              </Link>
            )
          )}
          {pathname !== '/login' && (
          <Link to="/post" className="button sell">
            + {t('Sell')}
          </Link>
          )}
        </span>
      </nav>
    </header>
  );
}

// Phone tab bar: the five things people do most.
function TabBar() {
  const { user } = useAuth();
  const { unreadChats } = useData();
  const { t } = useI18n();
  return (
    <nav className="tabbar" aria-label={t('Main')}>
      <NavLink to="/" end>
        <Icon name="home" />
        {t('Home')}
      </NavLink>
      <NavLink to="/chats" className="with-count">
        <Icon name="chat" />
        {t('Chats')}
        {unreadChats > 0 && <span className="count">{unreadChats}</span>}
      </NavLink>
      <NavLink to="/post" className="tab-sell">
        <span className="sell-dot"><Icon name="plus" strokeWidth={2.6} /></span>
        {t('Sell')}
      </NavLink>
      <NavLink to="/my-ads">
        <Icon name="list" />
        {t('My ads')}
      </NavLink>
      <NavLink to={user ? '/profile' : '/login'}>
        {user?.avatar ? <Avatar name={user.name} src={user.avatar} className="tab-avatar" /> : <Icon name="user" />}
        {user ? t('Account') : t('Log in')}
      </NavLink>
    </nav>
  );
}

// Pop-up for a new chat message while the person is on another page.
function Toast() {
  const { toast, setToast } = useData();
  const { t } = useI18n();
  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(timer);
  }, [toast, setToast]);
  if (!toast) return null;
  return (
    <div className="toast" role="status">
      <Link to={toast.link} onClick={() => setToast(null)}>
        <strong>💬 {toast.title}</strong>
        <span>{toast.text}</span>
      </Link>
      <button className="link" onClick={() => setToast(null)} aria-label={t('Close')}>
        ✕
      </button>
    </div>
  );
}

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function Footer() {
  const { t } = useI18n();
  return (
    <footer className="footer">
      <Link to="/info/safety">{t('Safety tips')}</Link>
      <Link to="/info/help">{t('Help')}</Link>
      <Link to="/info/terms">{t('Terms of use')}</Link>
      <Link to="/info/privacy">{t('Privacy policy')}</Link>
      <Link to="/info/contact">{t('Contact us')}</Link>
    </footer>
  );
}

// Sends visitors who are not logged in to the login page.
function RequireLogin({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <p className="muted">Loading...</p>;
  return user ? children : <Navigate to="/login" replace />;
}

// Only admins may open the page; everyone else goes back to the home page.
function RequireAdmin({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <p className="muted">Loading...</p>;
  if (!user) return <Navigate to="/login" replace />;
  return user.role === 'admin' ? children : <Navigate to="/" replace />;
}

export default function App() {
  const { pathname } = useLocation();
  return (
    <>
      <ScrollToTop />
      <Header />
      <main className={`container ${pathname.startsWith('/chats') ? 'chat-page' : ''}`}>
        <Suspense fallback={<p className="muted page-loading">Loading...</p>}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/listings/:id" element={<ListingDetail />} />
          <Route path="/listings/:id/edit" element={<RequireLogin><EditAd /></RequireLogin>} />
          <Route path="/u/:id" element={<SellerProfile />} />
          <Route path="/info/:page" element={<Info />} />
          <Route path="/login" element={<Login />} />
          <Route path="/post" element={<RequireLogin><PostAd /></RequireLogin>} />
          <Route path="/my-ads" element={<RequireLogin><MyAds /></RequireLogin>} />
          <Route path="/chats" element={<RequireLogin><Chats /></RequireLogin>} />
          <Route path="/chats/:id" element={<RequireLogin><Chats /></RequireLogin>} />
          <Route path="/notifications" element={<RequireLogin><Notifications /></RequireLogin>} />
          <Route path="/profile" element={<RequireLogin><Profile /></RequireLogin>} />
          <Route path="/admin" element={<RequireAdmin><Admin /></RequireAdmin>} />
          <Route path="*" element={<p>Page not found.</p>} />
        </Routes>
        </Suspense>
      </main>
      {!pathname.startsWith('/chats') && <Footer />}
      {/* Forms that have their own bottom button, and login, do not need the tab bar */}
      {!['/login', '/post'].includes(pathname) && !pathname.endsWith('/edit') && <TabBar />}
      <Toast />
    </>
  );
}
