const STATUS_CLASS = {
  Confirmed: 'badge-ok', Approved: 'badge-ok',
  Pending: 'badge-pending', Rejected: 'badge-off', Cancelled: 'badge-off', Suspended: 'badge-off',
};
export default function StatusBadge({ status }) {
  return <span className={`badge ${STATUS_CLASS[status] || 'badge-neutral'}`}>{status}</span>;
}
