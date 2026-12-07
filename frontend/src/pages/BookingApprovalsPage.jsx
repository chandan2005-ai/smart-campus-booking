import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, hhmm, prettyDate } from '../api.js';
import StatusBadge from '../components/StatusBadge.jsx';

export default function BookingApprovalsPage() {
  const [rows, setRows] = useState([]);
  const [history, setHistory] = useState([]);
  const [status, setStatus] = useState('Pending');
  const [role, setRole] = useState('All roles');
  const [resourceSearch, setResourceSearch] = useState('');
  const [bookingDate, setBookingDate] = useState('');
  const [authorityFilter, setAuthorityFilter] = useState('All authorities');
  const [tab, setTab] = useState('requests');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [bookings, events] = await Promise.all([api.getAdminBookings(), api.getBookingApprovalHistory()]);
      setRows(bookings); setHistory(events);
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const visibleRows = useMemo(() => rows.filter((item) => {
    const matchesResource = !resourceSearch.trim() || item.resource_name.toLowerCase().includes(resourceSearch.trim().toLowerCase());
    const matchesAuthority = authorityFilter === 'All authorities' || (authorityFilter === 'Not required' ? !item.expected_authority : item.expected_authority === authorityFilter);
    return (status === 'All statuses' || item.status === status)
      && (role === 'All roles' || item.user_role === role)
      && matchesResource
      && (!bookingDate || String(item.booking_date).slice(0, 10) === bookingDate)
      && matchesAuthority;
  }), [rows, status, role, resourceSearch, bookingDate, authorityFilter]);

  const counts = useMemo(() => ({
    pending: rows.filter((item) => item.status === 'Pending').length,
    confirmed: rows.filter((item) => item.status === 'Confirmed').length,
    rejected: rows.filter((item) => item.status === 'Rejected').length,
    cancelled: rows.filter((item) => item.status === 'Cancelled').length,
    pendingStudents: rows.filter((item) => item.status === 'Pending' && item.user_role === 'Student').length,
    pendingFaculty: rows.filter((item) => item.status === 'Pending' && item.user_role === 'Faculty').length,
    total: rows.length,
  }), [rows]);

  const download = async (booking) => {
    setError('');
    try {
      const blob = await api.downloadPermissionDocument(booking.id);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url; anchor.download = booking.original_filename || `booking-${booking.id}-permission-letter`;
      document.body.appendChild(anchor); anchor.click(); anchor.remove(); URL.revokeObjectURL(url);
    } catch (err) { setError(err.message); }
  };

  const approve = async (booking) => {
    if (!booking.permission_document_valid) {
      setError(`Approval blocked: ${booking.permission_document_issue || 'the permission letter or booking policy could not be verified.'}`); return;
    }
    const verificationText = booking.expected_authority ? `Confirm that you have opened and manually checked the ${booking.expected_authority} permission letter.` : 'This Faculty AIB booking is exempt from a Principal letter under the policy.';
    if (!window.confirm(`Approve booking #${booking.id} for ${booking.resource_name}?\n\n${verificationText}`)) return;
    setBusyId(booking.id); setError(''); setNotice('');
    try { const result = await api.approveBooking(booking.id); setNotice(result.message); await load(); }
    catch (err) { setError(err.message); }
    finally { setBusyId(null); }
  };

  const reject = async (booking) => {
    const reason = window.prompt(`Enter a rejection reason for booking #${booking.id}:`, '');
    if (reason === null) return;
    if (!reason.trim()) { setError('A rejection reason is required.'); return; }
    setBusyId(booking.id); setError(''); setNotice('');
    try { const result = await api.rejectBooking(booking.id, reason.trim()); setNotice(result.message); await load(); }
    catch (err) { setError(err.message); }
    finally { setBusyId(null); }
  };

  return (
    <section className="admin-page">
      <div className="admin-welcome"><div><p className="eyebrow">CAMPUS OPERATIONS</p><h1>Booking approvals</h1><p className="muted">Review permission letters and decide pending campus resource requests.</p></div><button className="btn btn-ghost" onClick={load}>Refresh</button></div>
      {error && <div className="banner banner-error" role="alert">{error}</div>}
      {notice && <div className="banner banner-ok" role="status">{notice}</div>}
      <div className="stats-grid booking-stats">
        <article className="stat-card"><p>Total bookings</p><strong>{counts.total}</strong></article>
        <article className="stat-card stat-amber"><p>Pending</p><strong>{counts.pending}</strong></article>
        <article className="stat-card stat-green"><p>Confirmed</p><strong>{counts.confirmed}</strong></article>
        <article className="stat-card stat-red"><p>Rejected</p><strong>{counts.rejected}</strong></article>
        <article className="stat-card"><p>Cancelled</p><strong>{counts.cancelled}</strong></article>
        <article className="stat-card stat-amber"><p>Pending Students</p><strong>{counts.pendingStudents}</strong></article>
        <article className="stat-card stat-amber"><p>Pending Faculty</p><strong>{counts.pendingFaculty}</strong></article>
      </div>
      <div className="admin-tabs"><button className={tab === 'requests' ? 'admin-tab-active' : ''} onClick={() => setTab('requests')}>Booking requests</button><button className={tab === 'history' ? 'admin-tab-active' : ''} onClick={() => setTab('history')}>Decision history</button></div>
      {tab === 'requests' ? <>
        <div className="filter-panel booking-filter">
          <label>Booking status<select value={status} onChange={(e) => setStatus(e.target.value)}>{['Pending','All statuses','Confirmed','Rejected','Cancelled'].map((value) => <option key={value}>{value}</option>)}</select></label>
          <label>User role<select value={role} onChange={(e) => setRole(e.target.value)}><option>All roles</option><option>Student</option><option>Faculty</option></select></label>
          <label>Resource<input value={resourceSearch} onChange={(e) => setResourceSearch(e.target.value)} placeholder="Search resource name" /></label>
          <label>Booking date<input type="date" value={bookingDate} onChange={(e) => setBookingDate(e.target.value)} /></label>
          <label>Permission authority<select value={authorityFilter} onChange={(e) => setAuthorityFilter(e.target.value)}><option>All authorities</option><option>HOD</option><option>Principal</option><option>Not required</option></select></label>
        </div>
        {loading ? <div className="empty">Loading booking requests…</div> : visibleRows.length === 0 ? <div className="empty"><strong>No booking requests found.</strong><span>Change the filters or refresh the queue.</span></div> :
          <div className="table-wrap admin-table-wrap"><table><thead><tr><th>Booking</th><th>Requester</th><th>Resource / Type</th><th>Schedule</th><th>Permission letter</th><th>Status</th><th>Decision</th></tr></thead><tbody>
            {visibleRows.map((booking) => {
              const required = booking.expected_authority;
              const docOkay = booking.permission_document_valid === true;
              return <tr key={booking.id}>
                <td><strong>#{booking.id}</strong><div className="muted small">{booking.purpose}</div></td>
                <td><strong>{booking.user_name}</strong><div className="muted small">{booking.user_role} · {booking.user_email}</div><div className="muted small">{booking.department || 'Department not provided'}</div></td>
                <td><strong>{booking.resource_name}</strong><div className="muted small">{booking.resource_type_at_booking === 'AIB_DEPARTMENT' ? 'AIB department room' : 'Shared campus facility'}</div></td>
                <td>{prettyDate(booking.booking_date)}<div className="muted small">{hhmm(booking.start_time)}–{hhmm(booking.end_time)}</div></td>
                <td>{required ? <><strong>{required} required</strong><div className="muted small">{booking.original_filename || 'Missing document'}{booking.file_format ? ` · ${booking.file_format}` : ''}</div>{booking.permission_document_id && <button className="btn btn-ghost" onClick={() => download(booking)}>Download</button>}{booking.permission_document_valid === false && <div className="muted small">{booking.permission_document_issue || 'Document validation failed.'}</div>}</> : <><strong>Not required</strong><div className="muted small">Faculty · AIB room exception</div>{booking.permission_document_valid === false && <div className="muted small">{booking.permission_document_issue || 'Policy validation failed.'}</div>}</>}</td>
                <td><StatusBadge status={booking.status} />{booking.rejection_reason && <div className="muted small">{booking.rejection_reason}</div>}</td>
                <td><div className="action-group">{booking.status === 'Pending' && <><button className="btn btn-approve" disabled={busyId === booking.id || !docOkay} title={!docOkay ? (booking.permission_document_issue || `Missing or invalid ${required} letter`) : 'Approve after reviewing the request and document'} onClick={() => approve(booking)}>Approve</button><button className="btn btn-danger" disabled={busyId === booking.id} onClick={() => reject(booking)}>Reject</button></>}{busyId === booking.id && <span className="muted small">Saving…</span>}{booking.status !== 'Pending' && <span className="muted small">No action available</span>}</div></td>
              </tr>;
            })}
          </tbody></table></div>}
        <p className="field-hint">Approval means the Admin has reviewed the booking and the uploaded permission letter. AIB Faculty bookings are the only policy exception to the Principal-letter requirement.</p>
      </> : loading ? <div className="empty">Loading decision history…</div> : history.length === 0 ? <div className="empty">No booking decisions have been recorded yet.</div> :
        <div className="table-wrap"><table><thead><tr><th>Date</th><th>Booking</th><th>Requester</th><th>Resource</th><th>Admin</th><th>Decision</th><th>Reason</th></tr></thead><tbody>{history.map((event) => <tr key={event.id}><td>{new Date(event.created_at).toLocaleString('en-IN')}</td><td>#{event.booking_id}</td><td>{event.user_name}</td><td>{event.resource_name}</td><td>{event.admin_name}</td><td><StatusBadge status={event.new_status} /></td><td>{event.reason || '—'}</td></tr>)}</tbody></table></div>}
    </section>
  );
}
