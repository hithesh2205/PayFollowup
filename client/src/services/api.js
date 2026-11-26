import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (
      error.response?.status === 401 &&
      !error.config.url.includes('/auth/me') &&
      !error.config.url.includes('/auth/login') &&
      !error.config.url.includes('/auth/signup')
    ) {
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

export default api;
