import { useCallback, useEffect, useState } from 'react';
import { api, prettyDate } from '../api.js';
import StatusBadge from '../components/StatusBadge.jsx';

const STATUSES = ['All statuses', 'Pending', 'Approved', 'Rejected', 'Suspended'];

export default function AdminDashboard() {
  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [history, setHistory] = useState([]);
  const [role, setRole] = useState('All roles');
  const [status, setStatus] = useState('Pending');
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState('accounts');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [selectedAccount, setSelectedAccount] = useState(null);
  const [detailsLoading, setDetailsLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [summary, accounts, events] = await Promise.all([
        api.getAdminDashboard(),
        api.getAdminUsers({ role: role === 'All roles' ? '' : role, status: status === 'All statuses' ? '' : status, search }),
        api.getApprovalHistory(),
      ]);
      setStats(summary); setUsers(accounts); setHistory(events);
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }, [role, status, search]);

  useEffect(() => { load(); }, [load]);

  const showDetails = async (account) => {
    setDetailsLoading(true); setSelectedAccount(null); setError('');
    try { setSelectedAccount(await api.getAdminUser(account.id)); }
    catch (err) { setError(err.message); }
    finally { setDetailsLoading(false); }
  };

  const updateStatus = async (account, nextStatus) => {
    let reason = '';
    if (nextStatus === 'Rejected') {
      reason = window.prompt(`Optional rejection reason for ${account.name}:`, '') || '';
    }
    if (!window.confirm(`Change ${account.name}'s account status to ${nextStatus}?`)) return;
    setBusyId(account.id); setError(''); setNotice('');
    try {
      const result = await api.updateAccountStatus(account.id, nextStatus, reason);
      setNotice(result.message);
      await load();
    } catch (err) { setError(err.message); }
    finally { setBusyId(null); }
  };

  const cards = [
    { label: 'Registered students', value: stats?.total_students ?? '—', tone: 'blue' },
    { label: 'Registered faculty', value: stats?.total_faculty ?? '—', tone: 'violet' },
    { label: 'Pending approvals', value: stats?.pending_approvals ?? '—', tone: 'amber' },
    { label: 'Approved accounts', value: stats?.approved_accounts ?? '—', tone: 'green' },
    { label: 'Rejected accounts', value: stats?.rejected_accounts ?? '—', tone: 'red' },
  ];

  return (
    <section className="admin-page">
      <div className="admin-welcome"><div><p className="eyebrow">ADMINISTRATION</p><h1>Account management</h1><p className="muted">Review campus access requests and manage registered accounts.</p></div><button className="btn btn-ghost" onClick={load}>↻ Refresh data</button></div>
      {error && <div className="banner banner-error" role="alert">{error}</div>}
      {notice && <div className="banner banner-ok" role="status">{notice}</div>}
      <div className="stats-grid">
        {cards.map((card) => <article className={`stat-card stat-${card.tone}`} key={card.label}><p>{card.label}</p><strong>{card.value}</strong></article>)}
      </div>

      <div className="admin-tabs"><button className={tab === 'accounts' ? 'admin-tab-active' : ''} onClick={() => setTab('accounts')}>Account requests & users <span>{stats?.pending_approvals ?? 0}</span></button><button className={tab === 'history' ? 'admin-tab-active' : ''} onClick={() => setTab('history')}>Approval history</button></div>

      {tab === 'accounts' ? <>
        <div className="filter-panel">
          <label>Search accounts<input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, campus ID, or email" /></label>
          <label>Role<select value={role} onChange={(e) => setRole(e.target.value)}><option>All roles</option><option>Student</option><option>Faculty</option></select></label>
          <label>Status<select value={status} onChange={(e) => setStatus(e.target.value)}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select></label>
        </div>
        {loading ? <div className="empty">Loading account records…</div> : users.length === 0 ? <div className="empty"><strong>No accounts match these filters.</strong><span>Try another status or search term.</span></div> :
          <div className="table-wrap admin-table-wrap"><table><thead><tr><th>User ID</th><th>Account</th><th>Campus ID</th><th>Role / Department</th><th>Registered</th><th>Status</th><th>Actions</th></tr></thead><tbody>
            {users.map((account) => <tr key={account.id}>
              <td>#{account.id}</td><td><strong>{account.name}</strong><div className="muted small">{account.email}</div></td>
              <td>{account.student_or_employee_id || '—'}</td>
              <td><strong>{account.role}</strong><div className="muted small">{account.department || 'Department not provided'}</div></td>
              <td>{prettyDate(String(account.created_at).slice(0, 10))}</td>
              <td><StatusBadge status={account.account_status} /></td>
              <td><div className="action-group">
                <button className="btn btn-ghost" onClick={() => showDetails(account)}>Details</button>
                {account.account_status !== 'Approved' && <button className="btn btn-approve" disabled={busyId === account.id} onClick={() => updateStatus(account, 'Approved')}>Approve</button>}
                {account.account_status !== 'Rejected' && <button className="btn btn-danger" disabled={busyId === account.id} onClick={() => updateStatus(account, 'Rejected')}>Reject</button>}
                {account.account_status === 'Approved' && <><button className="btn btn-ghost" disabled={busyId === account.id} onClick={() => updateStatus(account, 'Pending')}>Revoke approval</button><button className="btn btn-ghost" disabled={busyId === account.id} onClick={() => updateStatus(account, 'Suspended')}>Suspend</button></>}
                {['Suspended', 'Rejected'].includes(account.account_status) && <button className="btn btn-ghost" disabled={busyId === account.id} onClick={() => updateStatus(account, 'Pending')}>Reopen</button>}
                {busyId === account.id && <span className="muted small">Saving…</span>}
              </div></td>
            </tr>)}
          </tbody></table></div>}
      </> : <>
        {loading ? <div className="empty">Loading approval history…</div> : history.length === 0 ? <div className="empty">No account approval actions have been recorded yet.</div> :
          <div className="table-wrap"><table><thead><tr><th>Date</th><th>Account</th><th>Changed by</th><th>Previous status</th><th>New status</th><th>Reason</th></tr></thead><tbody>
            {history.map((item) => <tr key={item.id}><td>{new Date(item.created_at).toLocaleString('en-IN')}</td><td><strong>{item.account_name}</strong><div className="muted small">{item.account_email} · {item.account_role}</div></td><td>{item.admin_name}</td><td><StatusBadge status={item.previous_status} /></td><td><StatusBadge status={item.new_status} /></td><td>{item.reason || '—'}</td></tr>)}
          </tbody></table></div>}
      </>}

      {(selectedAccount || detailsLoading) && <div className="modal-backdrop" role="presentation" onClick={(event) => { if (event.target === event.currentTarget) setSelectedAccount(null); }}>
        <section className="details-modal" role="dialog" aria-modal="true" aria-labelledby="account-details-title">
          <div className="modal-head"><div><p className="eyebrow">ACCOUNT RECORD</p><h2 id="account-details-title">Account details</h2></div><button className="modal-close" onClick={() => setSelectedAccount(null)} aria-label="Close account details">×</button></div>
          {detailsLoading ? <p className="muted">Loading full account record…</p> : selectedAccount && <div className="details-grid">
            <div><small>Full name</small><strong>{selectedAccount.name}</strong></div><div><small>Role</small><strong>{selectedAccount.role}</strong></div>
            <div><small>Email</small><strong>{selectedAccount.email}</strong></div><div><small>Campus ID</small><strong>{selectedAccount.student_or_employee_id || '—'}</strong></div>
            <div><small>Department / Branch</small><strong>{selectedAccount.department || '—'}</strong></div><div><small>Year of study</small><strong>{selectedAccount.year_of_study || '—'}</strong></div>
            <div><small>Designation</small><strong>{selectedAccount.designation || '—'}</strong></div><div><small>Account status</small><strong><StatusBadge status={selectedAccount.account_status} /></strong></div>
            <div><small>Registered on</small><strong>{String(selectedAccount.created_at).slice(0, 19)}</strong></div><div><small>Last updated</small><strong>{String(selectedAccount.updated_at).slice(0, 19)}</strong></div>
            <div className="detail-wide"><small>Rejection reason</small><strong>{selectedAccount.rejection_reason || '—'}</strong></div>
          </div>}
          <div className="modal-actions"><button className="btn btn-primary" onClick={() => setSelectedAccount(null)}>Close</button></div>
        </section>
      </div>}
    </section>
  );
}
