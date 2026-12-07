import { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';
import Navbar from './components/Navbar.jsx';
import ResourcesPage from './pages/ResourcesPage.jsx';
import BookPage from './pages/BookPage.jsx';
import BookingsPage from './pages/BookingsPage.jsx';
import AuthPage from './pages/AuthPage.jsx';
import AdminDashboard from './pages/AdminDashboard.jsx';
import BookingApprovalsPage from './pages/BookingApprovalsPage.jsx';
import ResourceManagementPage from './pages/ResourceManagementPage.jsx';
import ProfilePage from './pages/ProfilePage.jsx';

export default function App() {
  const resetRequested = new URLSearchParams(window.location.search).has('reset');
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [page, setPage] = useState('resources');
  const [resources, setResources] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [initialDataLoaded, setInitialDataLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    api.me().then((result) => {
      if (!active) return;
      setUser(result.user);
      setPage(result.user.role === 'Admin' ? 'admin' : 'resources');
    }).catch(() => { if (active) setUser(null); }).finally(() => { if (active) setAuthLoading(false); });
    return () => { active = false; };
  }, []);

  const loadAll = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [resourceRows, bookingRows] = await Promise.all([api.getResources(), api.getBookings()]);
      setResources(resourceRows); setBookings(bookingRows); setError('');
    } catch (err) {
      setError(err.message);
      if (err.status === 401) setUser(null);
    } finally { setLoading(false); setInitialDataLoaded(true); }
  }, [user]);

  useEffect(() => { if (user) loadAll(); }, [user, loadAll]);

  const handleLogin = async (loggedInUser) => {
    let completeUser = loggedInUser;
    try { completeUser = (await api.me()).user; } catch { /* login response remains usable */ }
    setUser(completeUser);
    setInitialDataLoaded(false);
    setPage(completeUser.role === 'Admin' ? 'admin' : 'resources');
    setError('');
  };

  const handleLogout = async () => {
    try { await api.logout(); } catch { /* local signed-out state still removes protected content */ }
    setUser(null); setResources([]); setBookings([]); setInitialDataLoaded(false); setPage('resources'); setError('');
  };

  const startBooking = (id) => { setSelectedId(String(id)); setPage('book'); };
  const activeCount = user?.role === 'Admin'
    ? bookings.filter((booking) => booking.status === 'Pending').length
    : bookings.filter((booking) => ['Pending', 'Confirmed'].includes(booking.status)).length;

  if (authLoading && !resetRequested) return <div className="auth-loading">Loading secure campus portal…</div>;
  if (!user || resetRequested) return <AuthPage onLogin={handleLogin} />;

  return (
    <div className="app">
      <Navbar page={page} onNavigate={setPage} activeCount={activeCount} user={user} onLogout={handleLogout} />
      <div className="app-main">
        <main className="container">
          {error && <div className="banner banner-error" role="alert"><strong>Something went wrong.</strong> {error}<button className="btn btn-ghost" onClick={loadAll}>Try again</button></div>}
          {!initialDataLoaded && loading && <p className="muted">Loading campus data…</p>}
          {initialDataLoaded && loading && <p className="muted small refresh-indicator">Refreshing campus data…</p>}
          {initialDataLoaded && page === 'admin' && user.role === 'Admin' && <AdminDashboard />}
          {initialDataLoaded && page === 'admin-bookings' && user.role === 'Admin' && <BookingApprovalsPage />}
          {initialDataLoaded && page === 'admin-resources' && user.role === 'Admin' && <ResourceManagementPage resources={resources} onChanged={loadAll} />}
          {initialDataLoaded && page === 'resources' && user.role !== 'Admin' && <ResourcesPage resources={resources} onBook={startBooking} />}
          {initialDataLoaded && page === 'book' && user.role !== 'Admin' && <BookPage resources={resources} currentUser={user} selectedId={selectedId} setSelectedId={setSelectedId} onBooked={loadAll} goToBookings={() => setPage('bookings')} />}
          {initialDataLoaded && page === 'bookings' && <BookingsPage bookings={bookings} onChanged={loadAll} goToBook={() => setPage(user.role === 'Admin' ? 'admin-bookings' : 'book')} isAdmin={user.role === 'Admin'} />}
          {initialDataLoaded && page === 'profile' && <ProfilePage user={user} />}
        </main>
        <footer className="footer">Smart Campus Resource Booking System</footer>
      </div>
    </div>
  );
}
