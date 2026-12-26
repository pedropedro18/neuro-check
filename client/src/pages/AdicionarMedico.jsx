import { useState } from "react";

const API = import.meta.env.VITE_API_URL || "http://localhost:5000";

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
          Authorization: `Bearer ${localStorage.getItem("token")}`,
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

  return (
    <form onSubmit={guardar}>
      <h1>Adicionar médico</h1>
      <input name="full_name" placeholder="Nome completo" required />
      <input name="email" type="email" placeholder="Email" required />
      <input name="password" type="password" placeholder="Senha (mínimo 12)" minLength={12} required />
      <button>Criar conta</button>
      <p role="status">{msg}</p>
    </form>
  );
}