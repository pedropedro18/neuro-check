import { Routes, Route, Navigate } from "react-router-dom";
import Login from "./pages/Login.jsx";
import Pacientes from "./pages/Pacientes.jsx";

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/pacientes" element={<Pacientes />} />
      <Route path="*" element={<Navigate to="/login" />} />
    </Routes>
  );
}