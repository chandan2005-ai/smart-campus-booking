import { useState } from 'react';
import { api } from '../api.js';

const EMPTY = { name: '', category: 'Shared Campus Facility', location: '', capacity: '0', resource_type: 'SHARED_CAMPUS' };

export default function ResourceManagementPage({ resources, onChanged }) {
  const [form, setForm] = useState(EMPTY);
  const [drafts, setDrafts] = useState({});
  const [busyId, setBusyId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const updateDraft = (resource, field, value) => setDrafts((previous) => ({
    ...previous, [resource.id]: { ...(previous[resource.id] || resource), [field]: value },
  }));

  const addResource = async (event) => {
    event.preventDefault(); setError(''); setNotice(''); setSaving(true);
    try {
      const result = await api.createResource({ ...form, capacity: Number(form.capacity) });
      setNotice(result.message); setForm(EMPTY); await onChanged();
    } catch (err) { setError(err.message); }
    finally { setSaving(false); }
  };

  const saveResource = async (resource) => {
    const value = drafts[resource.id] || resource;
    setError(''); setNotice(''); setBusyId(resource.id);
    try {
      const result = await api.updateResource(resource.id, {
        resource_type: value.resource_type,
        is_available: Boolean(value.is_available),
        location: value.location,
        capacity: Number(value.capacity),
        category: value.category,
      });
      setNotice(result.message); await onChanged();
      setDrafts((previous) => { const next = { ...previous }; delete next[resource.id]; return next; });
    } catch (err) { setError(err.message); }
    finally { setBusyId(null); }
  };

  return (
    <section className="admin-page">
      <div className="page-head"><p className="eyebrow">CAMPUS CONFIGURATION</p><h1>Resource management</h1><p className="muted">Classify AIB department rooms and shared campus facilities. Classification controls the required permission letter.</p></div>
      {error && <div className="banner banner-error" role="alert">{error}</div>}{notice && <div className="banner banner-ok" role="status">{notice}</div>}
      <form className="panel resource-create form" onSubmit={addResource}>
        <h2>Add campus resource</h2>
        <div className="resource-create-grid">
          <label>Resource name<input required maxLength={100} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
          <label>Category<input required maxLength={100} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} /></label>
          <label>Location<input required maxLength={150} value={form.location} placeholder="Enter the actual campus location" onChange={(e) => setForm({ ...form, location: e.target.value })} /></label>
          <label>Capacity<input type="number" min="0" max="100000" required value={form.capacity} onChange={(e) => setForm({ ...form, capacity: e.target.value })} /><small className="field-hint">Use 0 when capacity has not yet been configured.</small></label>
          <label>Resource classification<select value={form.resource_type} onChange={(e) => setForm({ ...form, resource_type: e.target.value })}><option value="SHARED_CAMPUS">Shared campus facility</option><option value="AIB_DEPARTMENT">AIB department room</option></select></label>
        </div>
        <button className="btn btn-primary" type="submit" disabled={saving}>{saving ? 'Adding resource…' : 'Add resource'}</button>
      </form>
      <div className="panel resource-table-panel"><h2>Existing resources</h2><p className="muted small">Set AIB Department Room for all AIB rooms. Other resources should remain Shared Campus Facility.</p>
        {resources.length === 0 ? <div className="empty">No resources found.</div> : <div className="table-wrap"><table className="resource-table"><thead><tr><th>Resource</th><th>Category</th><th>Location</th><th>Capacity</th><th>Classification</th><th>Available</th><th>Action</th></tr></thead><tbody>{resources.map((resource) => {
          const value = drafts[resource.id] || resource;
          return <tr key={resource.id}>
            <td><strong>{resource.name}</strong></td>
            <td><input aria-label={`${resource.name} category`} value={value.category || ''} onChange={(e) => updateDraft(resource, 'category', e.target.value)} /></td>
            <td><input aria-label={`${resource.name} location`} value={value.location || ''} onChange={(e) => updateDraft(resource, 'location', e.target.value)} /></td>
            <td><input aria-label={`${resource.name} capacity`} type="number" min="0" max="100000" value={value.capacity ?? 0} onChange={(e) => updateDraft(resource, 'capacity', e.target.value)} /></td>
            <td><select aria-label={`${resource.name} classification`} value={value.resource_type || 'SHARED_CAMPUS'} onChange={(e) => updateDraft(resource, 'resource_type', e.target.value)}><option value="SHARED_CAMPUS">Shared facility</option><option value="AIB_DEPARTMENT">AIB department room</option></select></td>
            <td><input aria-label={`${resource.name} availability`} type="checkbox" checked={Boolean(value.is_available)} onChange={(e) => updateDraft(resource, 'is_available', e.target.checked)} /></td>
            <td><button className="btn btn-approve" disabled={busyId === resource.id} onClick={() => saveResource(resource)}>{busyId === resource.id ? 'Saving…' : 'Save'}</button></td>
          </tr>;
        })}</tbody></table></div>}
      </div>
    </section>
  );
}
