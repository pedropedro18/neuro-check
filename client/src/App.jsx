import { Routes, Route, Navigate } from "react-router-dom";
import Login from "./pages/Login.jsx";
import Pacientes from "./pages/Pacientes.jsx";
import PacienteDetalhe from "./pages/PacienteDetalhe.jsx";
import Consultas from "./pages/Consultas.jsx";
import FilaEspera from "./pages/FilaEspera";
 import AdicionarMedico from "./pages/AdicionarMedico";

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/pacientes" element={<Pacientes />} />
      <Route path="*" element={<Navigate to="/login" />} />
      <Route path="/pacientes/:id" element={<PacienteDetalhe />} />
      <Route path="/consultas" element={<Consultas />} />
      <Route path="/fila" element={<FilaEspera />} />
      <Route path="/medicos" element={<AdicionarMedico />} />
    </Routes>
  );
}