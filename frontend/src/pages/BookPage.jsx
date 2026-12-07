import { useEffect, useMemo, useState } from 'react';
import { api, todayISO, hhmm, prettyDate } from '../api.js';

const MAX_UPLOAD_BYTES = Number(import.meta.env.VITE_PERMISSION_UPLOAD_MAX_BYTES) || 10 * 1024 * 1024;
const ALLOWED_EXTENSIONS = ['.pdf', '.png', '.docx'];
const formatBytes = (bytes) => bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(2)} MB`;

function permissionAuthority(role, resource) {
  if (role === 'Student') return 'HOD';
  if (role === 'Faculty' && resource?.resource_type === 'AIB_DEPARTMENT') return null;
  if (role === 'Faculty') return 'Principal';
  return null;
}

export default function BookPage({ resources, currentUser, selectedId, setSelectedId, onBooked, goToBookings }) {
  const [date, setDate] = useState(todayISO());
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('11:00');
  const [purpose, setPurpose] = useState('');
  const [file, setFile] = useState(null);
  const [fileInputKey, setFileInputKey] = useState(0);
  const [step, setStep] = useState(1);
  const [slots, setSlots] = useState([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slotsError, setSlotsError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const bookable = resources.filter((r) => r.is_available);
  const selected = resources.find((r) => String(r.id) === String(selectedId));
  const authority = useMemo(() => permissionAuthority(currentUser.role, selected), [currentUser.role, selected]);

  const loadSlots = async () => {
    if (!selectedId || !date) { setSlots([]); setSlotsError(''); setSlotsLoading(false); return; }
    setSlotsLoading(true); setSlotsError('');
    try { setSlots(await api.getSlots(selectedId, date)); }
    catch (err) { setSlots([]); setSlotsError(err.message || 'Could not verify availability. Refresh and try again.'); }
    finally { setSlotsLoading(false); }
  };

  useEffect(() => { loadSlots(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [selectedId, date]);

  const validateStepOne = () => {
    if (!selectedId || !selected || !selected.is_available) return 'Choose an available resource.';
    if (!date || date < todayISO()) return 'Choose today or a future date.';
    if (!startTime || !endTime || endTime <= startTime) return 'End time must be later than start time.';
    if (slotsLoading) return 'Please wait while resource availability is checked.';
    if (slotsError) return 'Resource availability could not be verified. Refresh the page and try again.';
    const conflict = slots.find((slot) => startTime < hhmm(slot.end_time) && endTime > hhmm(slot.start_time));
    if (conflict) return `This time overlaps a reserved slot (${hhmm(conflict.start_time)}–${hhmm(conflict.end_time)}). Choose another time.`;
    if (!purpose.trim()) return 'Enter the purpose of the booking.';
    if (purpose.trim().length > 255) return 'Purpose must be 255 characters or fewer.';
    return '';
  };

  const setSelectedFile = (candidate) => {
    setError('');
    if (!candidate) { setFile(null); setFileInputKey((key) => key + 1); return; }
    const extension = `.${candidate.name.split('.').pop().toLowerCase()}`;
    if (!ALLOWED_EXTENSIONS.includes(extension)) { setFile(null); setFileInputKey((key) => key + 1); setError('Unsupported file. Upload a PDF, PNG, or DOCX document only.'); return; }
    if (candidate.size <= 0 || candidate.size > MAX_UPLOAD_BYTES) { setFile(null); setFileInputKey((key) => key + 1); setError('The permission letter must be greater than 0 bytes and no larger than 10 MB.'); return; }
    setFile(candidate);
  };

  const continueToStepTwo = () => {
    const message = validateStepOne();
    if (message) return setError(message);
    setError(''); setStep(2);
  };
  const continueToReview = () => {
    if (authority && !file) return setError(`Upload the required ${authority} permission letter before continuing.`);
    setError(''); setStep(3);
  };

  const handleSubmit = async () => {
    setError('');
    const stepError = validateStepOne();
    if (stepError) { setStep(1); return setError(stepError); }
    if (authority && !file) { setStep(2); return setError(`Upload the required ${authority} permission letter before submitting.`); }
    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('resource_id', String(Number(selectedId)));
      formData.append('booking_date', date);
      formData.append('start_time', startTime);
      formData.append('end_time', endTime);
      formData.append('purpose', purpose.trim());
      if (file) formData.append('permissionLetter', file);
      const result = await api.createBooking(formData);
      setConfirmation(result.message);
      setPurpose(''); setFile(null); setFileInputKey((key) => key + 1); setStep(1);
      await onBooked();
      await loadSlots();
    } catch (err) { setError(err.message); }
    finally { setSubmitting(false); }
  };

  return (
    <section>
      <div className="page-head"><p className="eyebrow">CAMPUS RESERVATIONS</p><h1>Book a resource</h1><p className="muted">Complete each step to submit a booking request for Admin review.</p></div>
      {confirmation && <div className="banner banner-ok" role="status"><span>✓ {confirmation}</span><button type="button" className="btn btn-ghost" onClick={goToBookings}>View my bookings</button></div>}
      {error && <div className="banner banner-error" role="alert">{error}</div>}
      <div className="stepper" aria-label="Booking progress">
        {['Booking details', 'Permission letter', 'Review & submit'].map((label, index) => <div className={`stepper-item ${step === index + 1 ? 'step-current' : step > index + 1 ? 'step-done' : ''}`} key={label}><span>{index + 1}</span><strong>{label}</strong></div>)}
      </div>

      <div className="two-col booking-layout">
        <section className="panel form">
          <div className="booking-owner"><span className="owner-avatar">{String(currentUser.name || 'U').charAt(0).toUpperCase()}</span><span><small>Booking for</small><strong>{currentUser.name}</strong><small>{currentUser.role} · {currentUser.email}</small></span></div>
          {step === 1 && <>
            <h2>1. Booking details</h2>
            <label>Resource<select value={selectedId} onChange={(e) => { setSelectedId(e.target.value); setSlotsLoading(true); setFile(null); setFileInputKey((key) => key + 1); }} required><option value="">Select a resource...</option>{bookable.map((r) => <option key={r.id} value={r.id}>{r.name} · {r.location}</option>)}</select></label>
            {selected && <p className="field-hint">Classification: {selected.resource_type === 'AIB_DEPARTMENT' ? 'AIB department room' : 'Shared campus facility'}</p>}
            <label>Booking date<input type="date" value={date} min={todayISO()} onChange={(e) => { setDate(e.target.value); setSlotsLoading(true); }} required /></label>
            <div className="row"><label>Start time<input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} required /></label><label>End time<input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} required /></label></div>
            <label>Purpose<input type="text" value={purpose} maxLength={255} placeholder="e.g. Department seminar" onChange={(e) => setPurpose(e.target.value)} required /></label>
            <button className="btn btn-primary btn-wide" type="button" disabled={slotsLoading} onClick={continueToStepTwo}>Continue to permission</button>
          </>}

          {step === 2 && <>
            <h2>2. Permission letter</h2>
            {authority ? <>
              <div className="policy-instruction"><strong>{authority} permission required</strong><p>{authority === 'HOD' ? 'Students must upload an official permission letter issued by their Head of Department (HOD) for every campus resource booking.' : 'Faculty members must upload the Principal’s permission letter when booking shared campus facilities.'}</p></div>
              <label>Upload {authority} permission letter<input key={fileInputKey} type="file" accept=".pdf,.png,.docx,application/pdf,image/png,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={(e) => setSelectedFile(e.target.files?.[0] || null)} /></label>
              <p className="field-hint">Accepted formats: PDF, PNG, DOCX. Maximum file size: 10 MB.</p>
            </> : <div className="policy-exemption"><strong>Principal permission letter not required</strong><p>This Faculty booking is for an AIB department room. The booking will still be submitted to the Admin approval queue.</p></div>}
            {file && <div className="file-chip"><div><strong>{file.name}</strong><small>{file.name.split('.').pop().toUpperCase()} · {formatBytes(file.size)}</small></div><button type="button" className="btn btn-ghost" onClick={() => { setFile(null); setFileInputKey((key) => key + 1); }}>Remove</button></div>}
            <div className="step-actions"><button type="button" className="btn btn-ghost" onClick={() => { setError(''); setStep(1); }}>Back</button><button type="button" className="btn btn-primary" onClick={continueToReview}>Review booking</button></div>
          </>}

          {step === 3 && <>
            <h2>3. Review your request</h2>
            <div className="review-grid">
              <div><small>Requested by</small><strong>{currentUser.name} · {currentUser.role}</strong></div>
              <div><small>Resource</small><strong>{selected?.name || '—'}</strong></div>
              <div><small>Date</small><strong>{prettyDate(date)}</strong></div>
              <div><small>Time</small><strong>{startTime} to {endTime}</strong></div>
              <div className="review-wide"><small>Purpose</small><strong>{purpose.trim()}</strong></div>
              <div><small>Permission authority</small><strong>{authority || 'Not required for Faculty AIB room'}</strong></div>
              <div><small>Permission document</small><strong>{file ? `${file.name} · ${formatBytes(file.size)}` : 'No document required under this policy'}</strong></div>
            </div>
            <div className="policy-instruction"><strong>Booking status after submission: Pending</strong><p>Your booking is not confirmed until an Admin reviews the request and approves it.</p></div>
            <div className="step-actions"><button type="button" className="btn btn-ghost" onClick={() => { setError(''); setStep(2); }}>Back</button><button type="button" className="btn btn-primary" disabled={submitting} onClick={handleSubmit}>{submitting ? 'Submitting…' : 'Submit booking request'}</button></div>
          </>}
        </section>

        <aside className="panel availability-panel"><div><p className="eyebrow">AVAILABILITY</p><h2>{selected ? selected.name : 'Select a resource'}</h2><p className="muted">{date ? prettyDate(date) : 'Choose a date'}</p></div>
          {slotsLoading ? <p className="muted">Checking availability…</p> : slotsError ? <p className="banner banner-error" role="alert">{slotsError}</p> : !selected ? <p className="empty small">Select a resource to see reserved times.</p> : slots.length === 0 ? <p className="free">No pending or confirmed reservations for this date.</p> : <ul className="slot-list">{slots.map((slot, index) => <li key={index}><strong>{hhmm(slot.start_time)} to {hhmm(slot.end_time)}</strong><span className="muted">Reserved slot</span></li>)}</ul>}
          <div className="availability-note"><strong>Reservation policy</strong><p>Pending and confirmed requests both hold their time slot until the request is rejected or cancelled.</p></div>
        </aside>
      </div>
    </section>
  );
}
