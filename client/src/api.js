import axios from "axios";

const api = axios.create({
  baseURL: "http://neuro-check.onrender.com/api",
});

api.interceptors.request.use((config) => {
  const token = sessionStorage.getItem("token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export default api;