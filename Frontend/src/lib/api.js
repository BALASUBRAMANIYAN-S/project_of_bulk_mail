import axios from 'axios';

// While developing, the backend runs on port 5000. Once built (e.g. on Vercel, where both run on one
// domain), the page calls /api on its own address. Set VITE_API_URL if the backend is somewhere else.
export const API_URL = (import.meta.env.VITE_API_URL ?? (import.meta.env.DEV ? 'http://localhost:5000' : '')).replace(/\/$/, '');
export const SERVER_NAME = API_URL || window.location.origin;

const KEY_STORE = 'bulkmail-access-key';
export const getAccessKey = () => localStorage.getItem(KEY_STORE) || '';
export const setAccessKey = (key) => (key ? localStorage.setItem(KEY_STORE, key) : localStorage.removeItem(KEY_STORE));

const api = axios.create({ baseURL: API_URL, timeout: 20000 });

api.interceptors.request.use((req) => {
  const key = getAccessKey();
  if (key) req.headers['x-access-key'] = key;
  return req;
});

// turns any failed request into a short sentence for the page
export const errorText = (err) => {
  if (err?.response?.data?.error) return err.response.data.error;
  if (err?.code === 'ERR_NETWORK' || !err?.response) return `Cannot reach the server at ${SERVER_NAME}. Is the backend running?`;
  return `The server answered with an error (${err.response.status}).`;
};

export const getStatus = () => api.get('/api/status').then((r) => r.data);
export const checkKey = () => api.post('/api/check-key').then((r) => r.data);
export const verifyGmail = (login) => api.post('/api/gmail/verify', login, { timeout: 30000 }).then((r) => r.data);
export const sendBatch = (data) => api.post('/api/send', data, { timeout: 120000 }).then((r) => r.data);
export const saveCampaign = (data) => api.post('/api/campaigns', data).then((r) => r.data);
export const getHistory = () => api.get('/api/campaigns').then((r) => r.data);
export const deleteCampaign = (id) => api.delete(`/api/campaigns/${id}`).then((r) => r.data);
