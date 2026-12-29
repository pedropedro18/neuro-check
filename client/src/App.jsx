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
      <style>{css}</style>
      <nav className="menu">
        <NavLink to="/pacientes">Pacientes</NavLink>
        <NavLink to="/consultas">Consultas</NavLink>
        <NavLink to="/fila">Fila de espera</NavLink>
        {lerRole() === "admin" && <NavLink to="/medicos">Adicionar médicos</NavLink>}
        <button type="button" onClick={sair}>Sair</button>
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
        <Route path="/medicos" element={<AdicionarMedico />} />
      </Route>
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
}

const css = `
.menu { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 12px 16px; background: #0f6b7a; border-radius: 10px; font-family: "Segoe UI", system-ui, sans-serif; }
.menu a { padding: 8px 14px; border-radius: 8px; color: #fff; text-decoration: none; font-weight: 600; }
.menu a:hover { background: rgba(255,255,255,.15); }
.menu a.active { background: #fff; color: #0f6b7a; }
.menu button { margin-left: auto; padding: 8px 16px; border: 1px solid #fff; border-radius: 8px; background: transparent; color: #fff; font: inherit; font-weight: 600; cursor: pointer; }
.menu a:focus-visible, .menu button:focus-visible { outline: 3px solid #ffd166; outline-offset: 2px; }
`;