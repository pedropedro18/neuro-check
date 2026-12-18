import axios from "axios";

const api = axios.create({
  baseURL: "https://neuro-check.onrender.com",
  timeout: 60000, 
});

api.interceptors.request.use((config) => {
  const token = sessionStorage.getItem("token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export default api;