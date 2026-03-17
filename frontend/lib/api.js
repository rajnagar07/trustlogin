import axios from 'axios';
import Cookies from 'js-cookie';

const API = axios.create({
  baseURL: (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000') + '/api',
  withCredentials: true
});

API.interceptors.request.use(config => {
  const token = Cookies.get('trustlogin_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export default API;
