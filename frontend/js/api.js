const API = window.location.origin + '/api';

function getToken() { return localStorage.getItem('sh_token'); }
function getUser()  {
  try { return JSON.parse(localStorage.getItem('sh_user') || 'null'); } catch { return null; }
}
function setAuth(token, user) {
  localStorage.setItem('sh_token', token);
  localStorage.setItem('sh_user', JSON.stringify(user));
}
function clearAuth() {
  localStorage.removeItem('sh_token');
  localStorage.removeItem('sh_user');
}

async function apiFetch(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  const token   = getToken();
  if (token) headers['Authorization'] = `Bearer ${token}`;

  // Don't set Content-Type for FormData
  if (!(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
    if (options.body && typeof options.body === 'object') {
      options.body = JSON.stringify(options.body);
    }
  }

  const res  = await fetch(`${API}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));

  if (res.status === 401) {
    clearAuth();
    window.location.reload();
    return;
  }
  if (!res.ok) throw new Error(data.message || 'Request failed');
  return data;
}

// Auth
const AuthAPI = {
  register: (body) => apiFetch('/auth/register', { method: 'POST', body }),
  login:    (body) => apiFetch('/auth/login',    { method: 'POST', body }),
  me:       ()     => apiFetch('/auth/me'),
};

// Posts
const PostAPI = {
  feed:       ()         => apiFetch('/posts/feed'),
  explore:    ()         => apiFetch('/posts/explore'),
  saved:      ()         => apiFetch('/posts/saved'),
  get:        (id)       => apiFetch(`/posts/${id}`),
  create:     (fd)       => apiFetch('/posts', { method: 'POST', body: fd }),
  delete:     (id)       => apiFetch(`/posts/${id}`,         { method: 'DELETE' }),
  like:       (id)       => apiFetch(`/posts/${id}/like`,    { method: 'POST' }),
  save:       (id)       => apiFetch(`/posts/${id}/save`,    { method: 'POST' }),
  comment:    (id, text) => apiFetch(`/posts/${id}/comments`,{ method: 'POST', body: { text } }),
  delComment: (pid, cid) => apiFetch(`/posts/${pid}/comments/${cid}`, { method: 'DELETE' }),
};

// Users
const UserAPI = {
  search:      (q)  => apiFetch(`/users/search?q=${encodeURIComponent(q)}`),
  suggestions: ()   => apiFetch('/users/suggestions'),
  profile:     (u)  => apiFetch(`/users/${u}`),
  follow:      (id) => apiFetch(`/users/${id}/follow`, { method: 'POST' }),
  updateProfile: (fd) => apiFetch('/users/profile', { method: 'PUT', body: fd }),
};

// Notifications
const NotifAPI = {
  list:    () => apiFetch('/notifications'),
  readAll: () => apiFetch('/notifications/read-all', { method: 'POST' }),
};

// Messages
const MsgAPI = {
  conversations: ()         => apiFetch('/messages/conversations'),
  thread:        (uid)      => apiFetch(`/messages/${uid}`),
  send:          (uid, text) => apiFetch(`/messages/${uid}`, { method: 'POST', body: { text } }),
};
