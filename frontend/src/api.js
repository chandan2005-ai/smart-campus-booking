// All API calls use the Vite proxy in development and same-origin cookies in production.
async function request(path, options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const headers = { ...(isFormData ? {} : { 'Content-Type': 'application/json' }), ...(options.headers || {}) };
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) headers['X-CSRF-Protection'] = '1';
  let res;
  try {
    res = await fetch(`/api${path}`, {
      credentials: 'same-origin',
      ...options,
      method,
      headers,
    });
  } catch {
    throw new Error('Cannot reach the server. Make sure the backend is running on port 5000.');
  }
  let data = null;
  try { data = await res.json(); } catch { /* response may be empty */ }
  if (!res.ok) {
    const error = new Error((data && data.message) || 'Request failed.');
    error.status = res.status;
    throw error;
  }
  return data;
}

export const api = {
  register: (body) => request('/auth/register', { method: 'POST', body: JSON.stringify(body) }),
  login: (body) => request('/auth/login', { method: 'POST', body: JSON.stringify(body) }),
  me: () => request('/auth/me'),
  logout: () => request('/auth/logout', { method: 'POST' }),
  forgotPassword: (email) => request('/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) }),
  resetPassword: (body) => request('/auth/reset-password', { method: 'POST', body: JSON.stringify(body) }),
  getResources: () => request('/resources'),
  getBookings: () => request('/bookings'),
  getSlots: (resourceId, date) => request(`/resources/${resourceId}/bookings?date=${encodeURIComponent(date)}`),
  createBooking: (body) => request('/bookings', { method: 'POST', body: body instanceof FormData ? body : JSON.stringify(body) }),
  cancelBooking: (id) => request(`/bookings/${id}/cancel`, { method: 'PATCH' }),
  downloadMyPermissionDocument: async (id) => {
    const response = await fetch(`/api/bookings/${id}/permission-document`, { credentials: 'same-origin' });
    if (!response.ok) {
      let data = null; try { data = await response.json(); } catch {}
      throw new Error(data?.message || 'Could not retrieve the permission letter.');
    }
    return response.blob();
  },
  getAdminDashboard: () => request('/admin/dashboard'),
  getAdminUsers: (filters = {}) => {
    const query = new URLSearchParams(Object.entries(filters).filter(([, v]) => v));
    return request(`/admin/users?${query.toString()}`);
  },
  getAdminUser: (id) => request(`/admin/users/${id}`),
  updateAccountStatus: (id, status, reason = '') => request(`/admin/users/${id}/status`, {
    method: 'PATCH', body: JSON.stringify({ status, reason }),
  }),
  getApprovalHistory: () => request('/admin/approval-history'),
  getAdminBookings: (filters = {}) => {
    const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value));
    return request(`/admin/bookings?${query.toString()}`);
  },
  approveBooking: (id) => request(`/admin/bookings/${id}/approve`, { method: 'PATCH' }),
  rejectBooking: (id, reason) => request(`/admin/bookings/${id}/reject`, { method: 'PATCH', body: JSON.stringify({ reason }) }),
  getBookingApprovalHistory: () => request('/admin/booking-approval-history'),
  downloadPermissionDocument: async (id) => {
    const response = await fetch(`/api/admin/bookings/${id}/permission-document`, { credentials: 'same-origin' });
    if (!response.ok) {
      let data = null; try { data = await response.json(); } catch {}
      throw new Error(data?.message || 'Could not retrieve the permission letter.');
    }
    return response.blob();
  },
  createResource: (body) => request('/admin/resources', { method: 'POST', body: JSON.stringify(body) }),
  updateResource: (id, body) => request(`/admin/resources/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
};

export const todayISO = () => {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
export const hhmm = (t) => String(t).slice(0, 5);
export const prettyDate = (d) =>
  new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
