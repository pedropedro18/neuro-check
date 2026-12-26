import { useState } from "react";

const API = import.meta.env.VITE_API_URL || "http://localhost:5000";

function lerRole() {
  try {
    const t = localStorage.getItem("token").split(".")[1];
    return JSON.parse(atob(t.replace(/-/g, "+").replace(/_/g, "/"))).role;
  } catch {
    return "";
  }
}

export default function AdicionarMedico() {
  const [msg, setMsg] = useState("");

  async function guardar(e) {
    e.preventDefault();
    const form = e.target;
    setMsg("A guardar...");
    try {
      const r = await fetch(`${API}/api/users`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${sessionStorage.getItem("token")}`,
        },
        body: JSON.stringify(Object.fromEntries(new FormData(form))),
      });
      const d = await r.json();
      setMsg(d.mensagem || d.erro || d.error);
      if (r.ok) form.reset();
    } catch {
      setMsg("Sem ligação ao servidor.");
    }
  }

  if (lerRole() !== "admin") return null;

  return (
    <form
      onSubmit={guardar}
      style={{ display: "grid", gap: 12, maxWidth: 360, padding: 16 }}
    >
      <h2>Adicionar médico</h2>
      <input name="full_name" placeholder="Nome completo" minLength={3} required />
      <input name="email" type="email" placeholder="Email" required />
      <input
        name="password"
        type="password"
        placeholder="Senha (mínimo 12)"
        minLength={12}
        required
      />
      <button>Criar conta</button>
      <p role="status">{msg}</p>
    </form>
  );
}