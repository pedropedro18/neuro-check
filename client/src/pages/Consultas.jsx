import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../api";

const mensagemErro = (e, alternativa) =>
  e.response?.data?.erro || e.response?.data?.error || alternativa;

export default function Consultas({ pacienteId }) {
  const [pacientes, setPacientes] = useState([]);
  const [consultas, setConsultas] = useState([]);
  const [form, setForm] = useState({ patient_id: "", quando: "", reason: "" });
  const [erro, setErro] = useState("");

  async function carregar() {
    try {
      const [p, c] = await Promise.all([
        api.get("/api/patients"),
        api.get("/api/appointments"),
      ]);
      setPacientes(p.data.pacientes || []);
      setConsultas(c.data || []);
      setErro("");
    } catch (e) {
      setErro(mensagemErro(e, "Erro ao carregar dados."));
    }
  }

  useEffect(() => {
    carregar();
  }, []);

  async function marcar(e) {
    e.preventDefault();
    setErro("");
    try {
      await api.post("/api/appointments", {
        patient_id: Number(pacienteId || form.patient_id),
        scheduled_at: new Date(form.quando).toISOString(),
        reason: form.reason,
      });
      setForm({ patient_id: "", quando: "", reason: "" });
      carregar();
    } catch (e) {
      setErro(mensagemErro(e, "Erro ao marcar consulta."));
    }
  }

  async function mudarEstado(id, status) {
    setErro("");
    try {
      await api.patch(`/api/appointments/${id}`, { status });
      carregar();
    } catch (e) {
      setErro(mensagemErro(e, "Erro ao atualizar."));
    }
  }

  const lista = pacienteId
    ? consultas.filter((c) => String(c.patient_id) === String(pacienteId))
    : consultas;

  return (
    <div
      style={
        pacienteId
          ? { marginTop: 24 }
          : { maxWidth: 700, margin: "0 auto", padding: 16 }
      }
    >
      {!pacienteId && <Link to="/pacientes">← Voltar</Link>}
      {pacienteId ? <h2>Consultas</h2> : <h1>Consultas</h1>}
      {erro && <p style={{ color: "crimson" }}>{erro}</p>}

      <form onSubmit={marcar} style={{ display: "grid", gap: 8 }}>
        {!pacienteId && (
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
        )}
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

      <h2>Próximas ({lista.length})</h2>
      {lista.map((c) => (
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