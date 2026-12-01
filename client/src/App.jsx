import { useEffect } from 'react';
import { Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from './auth.jsx';
import { useData } from './data.jsx';
import { useI18n } from './i18n.jsx';
import Home from './pages/Home.jsx';
import ListingDetail from './pages/ListingDetail.jsx';
import PostAd from './pages/PostAd.jsx';
import Login from './pages/Login.jsx';
import Profile from './pages/Profile.jsx';
import MyAds from './pages/MyAds.jsx';
import Admin from './pages/Admin.jsx';
import EditAd from './pages/EditAd.jsx';
import Chats from './pages/Chats.jsx';
import Notifications from './pages/Notifications.jsx';
import SellerProfile from './pages/SellerProfile.jsx';
import Info from './pages/Info.jsx';

function Header() {
  const { user, logout } = useAuth();
  const { unreadChats, unreadNotifs } = useData();
  const { t, lang, setLang } = useI18n();
  const navigate = useNavigate();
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
            🔔{unreadNotifs > 0 && <span className="count">{unreadNotifs}</span>}
          </Link>
        )}
        {/* On phones these move to the tab bar at the bottom */}
        <span className="desktop-nav">
          {user ? (
            <>
              {user.role === 'admin' && <Link to="/admin">{t('Admin')}</Link>}
              <Link to="/chats" className="with-count">
                💬 {t('Chats')}
                {unreadChats > 0 && <span className="count">{unreadChats}</span>}
              </Link>
              <Link to="/my-ads">{t('My ads')}</Link>
              <Link to="/profile">{user.name.split(' ')[0]}</Link>
              <button
                className="link"
                onClick={async () => {
                  await logout();
                  navigate('/');
                }}
              >
                {t('Log out')}
              </button>
            </>
          ) : (
            <Link to="/login">{t('Log in')}</Link>
          )}
          <Link to="/post" className="button sell">
            + {t('Sell')}
          </Link>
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
        <span>🏠</span>
        {t('Home')}
      </NavLink>
      <NavLink to="/chats" className="with-count">
        <span>💬</span>
        {t('Chats')}
        {unreadChats > 0 && <span className="count">{unreadChats}</span>}
      </NavLink>
      <NavLink to="/post" className="tab-sell">
        <span>＋</span>
        {t('Sell')}
      </NavLink>
      <NavLink to="/my-ads">
        <span>📋</span>
        {t('My ads')}
      </NavLink>
      <NavLink to={user ? '/profile' : '/login'}>
        <span>👤</span>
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
  return (
    <>
      <ScrollToTop />
      <Header />
      <main className="container">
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
      </main>
      <Footer />
      <TabBar />
      <Toast />
    </>
  );
}
