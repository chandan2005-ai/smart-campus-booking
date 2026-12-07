import { hhmm } from '../api.js';

const ICONS = {
  'Computer Lab': 'LAB',
  'Seminar Hall': 'HALL',
  Classroom: 'CLASS',
  Projector: 'AV',
  Equipment: 'EQP',
  'Shared Campus Facility': 'CAMP',
};

// The day strip covers 8:00 to 20:00
const DAY_START = 8 * 60;
const DAY_SPAN = 12 * 60;
const mins = (t) => {
  const [h, m] = String(t).split(':');
  return Number(h) * 60 + Number(m);
};

function DayStrip({ slots }) {
  return (
    <div>
      <div className="strip" role="img" aria-label="Today's bookings between 8 am and 8 pm">
        {slots.map((s, i) => {
          const left = Math.max(0, ((mins(s.start_time) - DAY_START) / DAY_SPAN) * 100);
          const right = Math.min(100, ((mins(s.end_time) - DAY_START) / DAY_SPAN) * 100);
          return <span key={i} className="strip-block" style={{ left: `${left}%`, width: `${Math.max(right - left, 1.5)}%` }} />;
        })}
      </div>
      <div className="strip-scale"><span>8 am</span><span>2 pm</span><span>8 pm</span></div>
    </div>
  );
}

export default function ResourceCard({ resource, onBook }) {
  const { name, category, location, capacity, is_available, today_slots, resource_type } = resource;
  const unit = category === 'Projector' || category === 'Equipment' ? 'Quantity' : 'Capacity';

  return (
    <article className={`card ${is_available ? '' : 'card-muted'}`}>
      <div className="card-head">
        <span className="icon-tile" aria-hidden="true">{resource_type === 'AIB_DEPARTMENT' ? 'AIB' : (ICONS[category] || 'SC')}</span>
        <div>
          <h3>{name}</h3>
          <p className="muted">{category} · {resource_type === 'AIB_DEPARTMENT' ? 'AIB department room' : 'Shared campus facility'}</p>
        </div>
      </div>

      <dl className="facts">
        <div><dt>Location</dt><dd>{location === 'To be configured' ? 'Not configured' : location}</dd></div>
        <div><dt>{unit}</dt><dd>{Number(capacity) === 0 ? 'Not configured' : capacity}</dd></div>
      </dl>

      <div className="today">
        <p className="today-title">
          {!is_available
            ? 'Not available for booking'
            : today_slots.length === 0
            ? 'Free all day today'
            : `Booked today: ${today_slots.map((s) => `${hhmm(s.start_time)}-${hhmm(s.end_time)}`).join(', ')}`}
        </p>
        {is_available && <DayStrip slots={today_slots} />}
      </div>

      <button className="btn btn-primary" disabled={!is_available} onClick={() => onBook(resource.id)}>
        {is_available ? 'Book this resource' : 'Unavailable'}
      </button>
    </article>
  );
}
