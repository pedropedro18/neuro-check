import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../services/api"; // AJUSTA: copia o import do Pacientes.jsx

export default function Consultas() {
  const [pacientes, setPacientes] = useState([]);
  const [consultas, setConsultas] = useState([]);
  const [form, setForm] = useState({ patient_id: "", quando: "", reason: "" });
  const [erro, setErro] = useState("");

  async function carregar() {
    try {
      const [p, c] = await Promise.all([
        api.get("/patients"),
        api.get("/appointments"),
      ]);
      setPacientes(p.data.pacientes || []);
      setConsultas(c.data || []);
    } catch (e) {
      setErro(e.response?.data?.error || "Erro ao carregar dados.");
    }
  }

  useEffect(() => {
    carregar();
  }, []);

  async function marcar(e) {
    e.preventDefault();
    setErro("");
    try {
      await api.post("/appointments", {
        patient_id: Number(form.patient_id),
        scheduled_at: new Date(form.quando).toISOString(),
        reason: form.reason,
      });
      setForm({ patient_id: "", quando: "", reason: "" });
      carregar();
    } catch (e) {
      setErro(e.response?.data?.error || "Erro ao marcar consulta.");
    }
  }

  async function mudarEstado(id, status) {
    try {
      await api.patch(`/appointments/${id}`, { status });
      carregar();
    } catch (e) {
      setErro(e.response?.data?.error || "Erro ao atualizar.");
    }
  }

  return (
    <div style={{ maxWidth: 700, margin: "0 auto", padding: 16 }}>
      <Link to="/pacientes">← Voltar</Link>
      <h1>Consultas</h1>
      {erro && <p style={{ color: "crimson" }}>{erro}</p>}

      <form onSubmit={marcar} style={{ display: "grid", gap: 8 }}>
        <select
          required
          value={form.patient_id}
          onChange={(e) => setForm({ ...form, patient_id: e.target.value })}
        >
          <option value="">Escolher paciente</option>
          {pacientes.map((p) => (
            <option key={p.id} value={p.id}>
              {p.patient_code} - {p.full_name}
            </option>
          ))}
        </select>
        <input
          type="datetime-local"
          required
          value={form.quando}
          onChange={(e) => setForm({ ...form, quando: e.target.value })}
        />
        <input
          placeholder="Motivo da consulta"
          maxLength={300}
          value={form.reason}
          onChange={(e) => setForm({ ...form, reason: e.target.value })}
        />
        <button type="submit">Marcar consulta</button>
      </form>

      <h2>Próximas ({consultas.length})</h2>
      {consultas.map((c) => (
        <div key={c.id} style={{ borderBottom: "1px solid #ccc", padding: 8 }}>
          <strong>{c.full_name}</strong>
          <div>
            {new Date(c.scheduled_at).toLocaleString("pt-PT")} · {c.status}
          </div>
          {c.reason && <div>{c.reason}</div>}
          {c.status === "agendada" && (
            <>
              <button onClick={() => mudarEstado(c.id, "realizada")}>
                Realizada
              </button>{" "}
              <button onClick={() => mudarEstado(c.id, "cancelada")}>
                Cancelar
              </button>
            </>
          )}
        </div>
      ))}
    </div>
  );
}