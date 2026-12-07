import { useState } from 'react';

export default function Navbar({ page, onNavigate, activeCount, user, onLogout }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const adminLinks = [
    { id: 'admin', label: 'Account management', icon: '▦' },
    { id: 'admin-bookings', label: 'Booking approvals', icon: '✓', count: activeCount },
    { id: 'admin-resources', label: 'Resource management', icon: '⌂' },
    { id: 'bookings', label: 'Booking history', icon: '▤' },
    { id: 'profile', label: 'My profile', icon: '○' },
  ];
  const userLinks = [
    { id: 'resources', label: 'Campus resources', icon: '⌂' },
    { id: 'book', label: 'Book a resource', icon: '+' },
    { id: 'bookings', label: 'My bookings', icon: '▤', count: activeCount },
    { id: 'profile', label: 'My profile', icon: '○' },
  ];
  const links = user.role === 'Admin' ? adminLinks : userLinks;
  const navigate = (id) => { onNavigate(id); setMobileOpen(false); };

  return <>
    <aside className={`sidebar ${mobileOpen ? 'sidebar-open' : ''}`}>
      <button className="sidebar-brand" type="button" onClick={() => navigate(user.role === 'Admin' ? 'admin' : 'resources')}>
        <span className="brand-mark">SC</span><span><strong>Smart Campus</strong><small>Resource Booking</small></span>
      </button>
      <div className="sidebar-section-label">WORKSPACE</div>
      <nav className="sidebar-nav" aria-label="Main navigation">
        {links.map((link) => <button key={link.id} className={`sidebar-link ${page === link.id ? 'sidebar-link-active' : ''}`} onClick={() => navigate(link.id)}>
          <span className="sidebar-icon" aria-hidden="true">{link.icon}</span><span>{link.label}</span>{link.count > 0 && <span className="sidebar-count">{link.count}</span>}
        </button>)}
      </nav>
      <div className="sidebar-bottom"><div className="sidebar-campus-mark">CAMPUS PORTAL</div><small>Secure resource reservations</small></div>
    </aside>
    <header className="topbar">
      <button type="button" className="mobile-menu-button" aria-label="Toggle navigation" aria-expanded={mobileOpen} onClick={() => setMobileOpen((open) => !open)}>☰</button>
      <div className="topbar-context"><span>Smart Campus Portal</span><small>{user.role} workspace</small></div>
      <div className="topbar-account">
        <button type="button" className={`profile-shortcut ${page === 'profile' ? 'profile-shortcut-active' : ''}`} onClick={() => navigate('profile')}>
          <span className="avatar">{String(user.name || 'U').trim().charAt(0).toUpperCase()}</span>
          <span><strong>{user.name}</strong><small>{user.role}</small></span>
        </button>
        <button className="btn btn-ghost topbar-signout" onClick={onLogout}>Sign out</button>
      </div>
    </header>
    {mobileOpen && <button className="sidebar-backdrop" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}
  </>;
}
