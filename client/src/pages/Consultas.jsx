import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../api";
import "./Consultas.css";

const FORM_VAZIO = { patient_id: "", quando: "", reason: "" };

const mensagemErro = (e, alternativa) =>
  e.response?.data?.erro || e.response?.data?.error || alternativa;

const formatarData = (data) =>
  new Date(data).toLocaleString("pt-PT", {
    dateStyle: "short",
    timeStyle: "short",
  });

const linkLembrete = ({ full_name, scheduled_at }) => {
  const texto = `Olá! Lembramos a consulta de ${full_name} marcada para ${formatarData(
    scheduled_at
  )}.`;
  return `https://wa.me/?text=${encodeURIComponent(texto)}`;
};

const eProxima = (c) =>
  c.status === "agendada" && new Date(c.scheduled_at) >= new Date();

const porData = (a, b) => new Date(a.scheduled_at) - new Date(b.scheduled_at);

function CartaoConsulta({ consulta, ocupado, onMudarEstado }) {
  const { id, full_name, scheduled_at, status, reason } = consulta;

  return (
    <div className="consulta">
      <strong>{full_name}</strong>
      <div>
        {formatarData(scheduled_at)} · {status}
      </div>
      {reason && <div>{reason}</div>}

      {eProxima(consulta) && (
        <div>
          <a href={linkLembrete(consulta)} target="_blank" rel="noreferrer">
            Enviar lembrete
          </a>
        </div>
      )}

      {status === "agendada" && (
        <div className="acoes">
          <button
            type="button"
            disabled={ocupado}
            onClick={() => onMudarEstado(id, "realizada")}
          >
            Realizada
          </button>
          <button
            type="button"
            className="cancelar"
            disabled={ocupado}
            onClick={() => {
              if (window.confirm(`Cancelar a consulta de ${full_name}?`)) {
                onMudarEstado(id, "cancelada");
              }
            }}
          >
            Cancelar
          </button>
        </div>
      )}
    </div>
  );
}

export default function Consultas({ pacienteId }) {
  const [pacientes, setPacientes] = useState([]);
  const [consultas, setConsultas] = useState([]);
  const [form, setForm] = useState(FORM_VAZIO);
  const [erro, setErro] = useState("");
  const [aCarregar, setACarregar] = useState(true);
  const [ocupado, setOcupado] = useState(false);

  const carregar = useCallback(async () => {
    try {
      // Na ficha de um paciente não é preciso pedir a lista de pacientes
      const [p, c] = await Promise.all([
        pacienteId ? null : api.get("/api/patients"),
        api.get("/api/appointments"),
      ]);
      if (p) setPacientes(p.data.pacientes || []);
      setConsultas(c.data || []);
      setErro("");
    } catch (e) {
      setErro(mensagemErro(e, "Erro ao carregar dados."));
    } finally {
      setACarregar(false);
    }
  }, [pacienteId]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  // Executa um pedido, recarrega a lista e evita cliques repetidos
  async function executar(pedido, alternativa) {
    setErro("");
    setOcupado(true);
    try {
      await pedido();
      await carregar();
    } catch (e) {
      setErro(mensagemErro(e, alternativa));
    } finally {
      setOcupado(false);
    }
  }

  function atualizarCampo(e) {
    const { name, value } = e.target;
    setForm((atual) => ({ ...atual, [name]: value }));
  }

  function marcar(e) {
    e.preventDefault();
    executar(async () => {
      await api.post("/api/appointments", {
        patient_id: Number(pacienteId || form.patient_id),
        scheduled_at: new Date(form.quando).toISOString(),
        reason: form.reason.trim(),
      });
      setForm(FORM_VAZIO);
    }, "Erro ao marcar consulta.");
  }

  const mudarEstado = (id, status) =>
    executar(
      () => api.patch(`/api/appointments/${id}`, { status }),
      "Erro ao atualizar."
    );

  const lista = pacienteId
    ? consultas.filter((c) => String(c.patient_id) === String(pacienteId))
    : consultas;

  const seccoes = [
    {
      titulo: "Próximas",
      itens: lista.filter(eProxima).sort(porData),
      vazio: "Não há consultas marcadas.",
    },
    {
      titulo: "Consultas anteriores",
      itens: lista.filter((c) => !eProxima(c)).sort((a, b) => porData(b, a)),
      vazio: "Ainda não há histórico.",
    },
  ];

  return (
    <div className={pacienteId ? "consultas embutido" : "consultas"}>
      {!pacienteId && <Link to="/pacientes">← Voltar</Link>}
      {pacienteId ? <h2>Consultas</h2> : <h1>Consultas</h1>}
      {erro && (
        <p className="erro" role="alert">
          {erro}
        </p>
      )}

      <form onSubmit={marcar}>
        {!pacienteId && (
          <select
            name="patient_id"
            aria-label="Paciente"
            required
            value={form.patient_id}
            onChange={atualizarCampo}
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
          name="quando"
          aria-label="Data e hora"
          required
          value={form.quando}
          onChange={atualizarCampo}
        />
        <input
          name="reason"
          aria-label="Motivo da consulta"
          placeholder="Motivo da consulta"
          maxLength={300}
          value={form.reason}
          onChange={atualizarCampo}
        />
        <button type="submit" disabled={ocupado}>
          {ocupado ? "A guardar..." : "Marcar consulta"}
        </button>
      </form>

      {aCarregar ? (
        <p>A carregar consultas...</p>
      ) : (
        seccoes.map(({ titulo, itens, vazio }) => (
          <section key={titulo}>
            <h2>
              {titulo} ({itens.length})
            </h2>
            {itens.length === 0 && <p>{vazio}</p>}
            {itens.map((c) => (
              <CartaoConsulta
                key={c.id}
                consulta={c}
                ocupado={ocupado}
                onMudarEstado={mudarEstado}
              />
            ))}
          </section>
        ))
      )}
    </div>
  );
}