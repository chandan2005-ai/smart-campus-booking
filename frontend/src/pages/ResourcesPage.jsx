import { useState } from 'react';
import ResourceCard from '../components/ResourceCard.jsx';

export default function ResourcesPage({ resources, onBook }) {
  const [filter, setFilter] = useState('All');
  const categories = ['All', ...new Set(resources.map((r) => r.category))];
  const visible = filter === 'All' ? resources : resources.filter((r) => r.category === filter);

  return (
    <section>
      <div className="page-head">
        <h1>Campus resources</h1>
        <p className="muted">Today's bookings show on each card. Choose a resource to reserve a time slot.</p>
      </div>

      <div className="chips" role="group" aria-label="Filter by category">
        {categories.map((c) => (
          <button key={c} className={`chip ${filter === c ? 'chip-active' : ''}`} onClick={() => setFilter(c)}>
            {c}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <p className="empty">No resources found. Run database/schema.sql to add sample data.</p>
      ) : (
        <div className="grid">
          {visible.map((r) => (
            <ResourceCard key={r.id} resource={r} onBook={onBook} />
          ))}
        </div>
      )}
    </section>
  );
}
