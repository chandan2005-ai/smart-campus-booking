import StatusBadge from '../components/StatusBadge.jsx';

export default function ProfilePage({ user }) {
  const details = [
    ['Full name', user.name], ['Email address', user.email], ['Account role', user.role],
    ['Account status', user.account_status], ['Student / Employee ID', user.student_or_employee_id],
    ['Department', user.department], ['Year of study', user.year_of_study],
    ['Designation', user.designation], ['Account created', user.created_at ? new Date(user.created_at).toLocaleDateString('en-IN') : null],
  ];
  return (
    <section className="profile-page">
      <div className="page-head"><p className="eyebrow">ACCOUNT</p><h1>My profile</h1><p className="muted">Your registered information and account details.</p></div>
      <div className="profile-card panel">
        <div className="profile-identity"><span className="profile-avatar">{String(user.name || 'U').trim().charAt(0).toUpperCase()}</span><div><h2>{user.name}</h2><p className="muted">{user.role} · {user.department || 'Department not specified'}</p><StatusBadge status={user.account_status} /></div></div>
        <div className="profile-grid">{details.map(([label, value]) => <div key={label}><small>{label}</small><strong>{label === 'Account status' ? <StatusBadge status={value} /> : value || 'Not provided'}</strong></div>)}</div>
      </div>
    </section>
  );
}
