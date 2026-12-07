import { useState } from 'react';
import { api, hhmm, prettyDate } from '../api.js';
import StatusBadge from '../components/StatusBadge.jsx';

export default function BookingsPage({ bookings, onChanged, goToBook, isAdmin = false }) {
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const download = async (booking) => {
    setError('');
    try {
      const blob = await api.downloadMyPermissionDocument(booking.id);
      const url = URL.createObjectURL(blob); const anchor = document.createElement('a');
      anchor.href = url; anchor.download = booking.original_filename || `booking-${booking.id}-permission-letter`;
      document.body.appendChild(anchor); anchor.click(); anchor.remove(); URL.revokeObjectURL(url);
    } catch (err) { setError(err.message); }
  };
  const cancel = async (booking) => {
    if (!window.confirm(`Cancel ${booking.resource_name} on ${prettyDate(booking.booking_date)}?`)) return;
    setError(''); setBusyId(booking.id);
    try { await api.cancelBooking(booking.id); await onChanged(); }
    catch (err) { setError(err.message); }
    finally { setBusyId(null); }
  };
  return (
    <section>
      <div className="page-head"><p className="eyebrow">{isAdmin ? 'CAMPUS OPERATIONS' : 'YOUR RESERVATIONS'}</p><h1>{isAdmin ? 'All campus bookings' : 'My bookings'}</h1><p className="muted">{isAdmin ? 'Review reservations across campus.' : 'Every reservation linked to your account. Cancel an eligible booking to free the slot.'}</p></div>
      {error && <div className="banner banner-error" role="alert">{error}</div>}
      {bookings.length === 0 ? <div className="empty"><p>{isAdmin ? 'There are no bookings yet.' : 'You have no bookings yet.'}</p>{!isAdmin && <button className="btn btn-primary" onClick={goToBook}>Book a resource</button>}</div> :
        <div className="table-wrap"><table><thead><tr><th>Resource</th><th>Date</th><th>Time</th>{isAdmin && <th>Booked by</th>}<th>Purpose</th><th>Status</th>{!isAdmin && <th aria-label="Actions"></th>}</tr></thead><tbody>
          {bookings.map((b) => <tr key={b.id} className={b.status === 'Cancelled' ? 'row-off' : ''}><td><strong>{b.resource_name}</strong><div className="muted small">{b.category}</div></td><td>{prettyDate(b.booking_date)}</td><td>{hhmm(b.start_time)} to {hhmm(b.end_time)}</td>{isAdmin && <td><strong>{b.user_name}</strong><div className="muted small">ID #{b.user_id}</div></td>}<td>{b.purpose}{b.original_filename && <div><button className="text-button" onClick={() => download(b)}>Download permission letter</button></div>}{b.rejection_reason && <div className="muted small">Rejection reason: {b.rejection_reason}</div>}</td><td><StatusBadge status={b.status} /></td>{!isAdmin && <td>{['Pending', 'Confirmed'].includes(b.status) && <button className="btn btn-danger" disabled={busyId === b.id} onClick={() => cancel(b)}>{busyId === b.id ? 'Cancelling…' : 'Cancel'}</button>}</td>}</tr>)}
        </tbody></table></div>}
    </section>
  );
}
