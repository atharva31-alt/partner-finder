import axios from 'axios';

const baseURL = import.meta.env.PF_BASE;

if (typeof window !== 'undefined') localStorage.removeItem('pf_token');
const api = axios.create({ baseURL, timeout: 15000 });
api.interceptors.response.use(
  (r) => r,
  (e) => {
    if (
      e.response?.status === 401 &&
      e.config.headers.Authorization &&
      !e.config.url.includes('/auth/password')
    ) {
      sessionStorage.removeItem('pf_token');
      location.reload();
    }
    return Promise.reject(e);
  },
);

api.interceptors.request.use((cfg) => {
  const token = sessionStorage.getItem('pf_token');
  if (token) cfg.headers.Authorization = `Bearer ${token}`;
  return cfg;
});

export default api;
