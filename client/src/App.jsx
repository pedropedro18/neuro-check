import {
  Routes, Route, Navigate, NavLink, Outlet, useNavigate,
} from "react-router-dom";
import Login from "./pages/Login.jsx";
import Pacientes from "./pages/Pacientes.jsx";
import PacienteDetalhe from "./pages/PacienteDetalhe.jsx";
import Consultas from "./pages/Consultas.jsx";
import FilaEspera from "./pages/FilaEspera";
import AdicionarMedico from "./pages/AdicionarMedico";

function lerRole() {
  try {
    const t = sessionStorage.getItem("token").split(".")[1];
    return JSON.parse(atob(t.replace(/-/g, "+").replace(/_/g, "/"))).role;
  } catch {
    return "";
  }
}

function Painel() {
  const navigate = useNavigate();
  if (!sessionStorage.getItem("token")) return <Navigate to="/login" replace />;

  function sair() {
    sessionStorage.removeItem("token");
    navigate("/login");
  }

  return (
    <>
      <nav style={{ display: "flex", flexWrap: "wrap", gap: 16, padding: 16 }}>
        <NavLink to="/pacientes">Pacientes</NavLink>
        <NavLink to="/consultas">Consultas</NavLink>
        <NavLink to="/fila">Fila de espera</NavLink>
        {lerRole() === "admin" && <NavLink to="/medicos">Médicos</NavLink>}
        <button onClick={sair}>Sair</button>
      </nav>
      <Outlet />
    </>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<Painel />}>
        <Route path="/pacientes" element={<Pacientes />} />
        <Route path="/pacientes/:id" element={<PacienteDetalhe />} />
        <Route path="/consultas" element={<Consultas />} />
        <Route path="/fila" element={<FilaEspera />} />
        <Route path="/Adicionar médicos" element={<AdicionarMedico />} />
      </Route>
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
}