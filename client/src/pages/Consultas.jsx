import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import api from "../api";
import "./Consultas.css";

const FORM_VAZIO = { patient_id: "", quando: "", reason: "" };

const ESTADOS = {
  agendada: "Agendada",
  realizada: "Realizada",
  cancelada: "Cancelada",
};

/* ---------- Funções auxiliares ---------- */

const mensagemErro = (e, alternativa) =>
  e.response?.data?.erro || e.response?.data?.error || alternativa;

const formatarData = (data) =>
  new Date(data).toLocaleString("pt-PT", {
    dateStyle: "short",
    timeStyle: "short",
  });

const linkLembrete = ({ full_name, scheduled_at }) => {
  const texto = `Olá! Lembramos a consulta de ${full_name} marcada para ${formatarData(scheduled_at)}.`;
  return `https://wa.me/?text=${encodeURIComponent(texto)}`;
};

const eFutura = (consulta) => new Date(consulta.scheduled_at) >= new Date();

const porData = (a, b) => new Date(a.scheduled_at) - new Date(b.scheduled_at);
const porDataInversa = (a, b) => porData(b, a);

function agruparConsultas(consultas) {
  const agendadas = consultas.filter((c) => c.status === "agendada");

  const seccoes = [
    {
      titulo: "Próximas",
      itens: agendadas.filter(eFutura).sort(porData),
      vazio: "Não há consultas marcadas.",
    },
    {
      // Sem texto "vazio": só aparece quando tem consultas
      titulo: "Por confirmar",
      itens: agendadas.filter((c) => !eFutura(c)).sort(porData),
    },
    {
      titulo: "Histórico",
      itens: consultas
        .filter((c) => c.status !== "agendada")
        .sort(porDataInversa),
      vazio: "Ainda não há histórico.",
    },
  ];

  return seccoes.filter((s) => s.itens.length > 0 || s.vazio);
}

/* ---------- Dados e pedidos à API ---------- */

function useConsultas(pacienteId) {
  const [pacientes, setPacientes] = useState([]);
  const [consultas, setConsultas] = useState([]);
  const [erro, setErro] = useState("");
  const [aCarregar, setACarregar] = useState(true);
  const [carregado, setCarregado] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const pedidoAtual = useRef(0);

  const carregar = useCallback(async () => {
    const numero = ++pedidoAtual.current;
    try {
      const [p, c] = await Promise.all([
        pacienteId ? null : api.get("/api/patients"),
        api.get("/api/appointments"),
      ]);
      // Ignora respostas antigas que cheguem atrasadas
      if (numero !== pedidoAtual.current) return;
      if (p) setPacientes(p.data.pacientes || []);
      setConsultas(c.data || []);
      setCarregado(true);
      setErro("");
    } catch (e) {
      if (numero !== pedidoAtual.current) return;
      setErro(mensagemErro(e, "Erro ao carregar dados."));
    } finally {
      if (numero === pedidoAtual.current) setACarregar(false);
    }
  }, [pacienteId]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  // Devolve true se o pedido à API correu bem
  async function executar(pedido, alternativa) {
    setErro("");
    setOcupado(true);
    try {
      await pedido();
      await carregar();
      return true;
    } catch (e) {
      setErro(mensagemErro(e, alternativa));
      return false;
    } finally {
      setOcupado(false);
    }
  }

  const marcar = (dados) =>
    executar(
      () => api.post("/api/appointments", dados),
      "Erro ao marcar consulta."
    );

  const mudarEstado = (id, status) =>
    executar(
      () => api.patch(`/api/appointments/${id}`, { status }),
      "Erro ao atualizar."
    );

  return {
    pacientes,
    consultas,
    erro,
    aCarregar,
    carregado,
    ocupado,
    carregar,
    marcar,
    mudarEstado,
  };
}

/* ---------- Componentes ---------- */

function FormConsulta({ pacienteId, pacientes, ocupado, onMarcar }) {
  const [form, setForm] = useState(FORM_VAZIO);

  function atualizarCampo(e) {
    const { name, value } = e.target;
    setForm((atual) => ({ ...atual, [name]: value }));
  }

  async function submeter(e) {
    e.preventDefault();
    const correuBem = await onMarcar({
      patient_id: Number(pacienteId || form.patient_id),
      scheduled_at: new Date(form.quando).toISOString(),
      reason: form.reason.trim(),
    });
    if (correuBem) setForm(FORM_VAZIO);
  }

  return (
    <form onSubmit={submeter}>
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
  );
}

function CartaoConsulta({ consulta, ocupado, onMudarEstado }) {
  const { id, full_name, scheduled_at, status, reason } = consulta;
  const agendada = status === "agendada";

  function cancelar() {
    if (window.confirm(`Cancelar a consulta de ${full_name}?`)) {
      onMudarEstado(id, "cancelada");
    }
  }

  return (
    <div className="consulta">
      <strong>{full_name}</strong>
      <div>
        {formatarData(scheduled_at)} · {ESTADOS[status] || status}
      </div>
      {reason && <div>{reason}</div>}

      {agendada && eFutura(consulta) && (
        <div>
          <a href={linkLembrete(consulta)} target="_blank" rel="noreferrer">
            Enviar lembrete
          </a>
        </div>
      )}

      {agendada && (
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
            onClick={cancelar}
          >
            Cancelar
          </button>
        </div>
      )}
    </div>
  );
}

export default function Consultas({ pacienteId }) {
  const {
    pacientes,
    consultas,
    erro,
    aCarregar,
    carregado,
    ocupado,
    carregar,
    marcar,
    mudarEstado,
  } = useConsultas(pacienteId);

  const lista = pacienteId
    ? consultas.filter((c) => String(c.patient_id) === String(pacienteId))
    : consultas;

  const Titulo = pacienteId ? "h2" : "h1";

  return (
    <div className={pacienteId ? "consultas embutido" : "consultas"}>
      {!pacienteId && <Link to="/pacientes">← Voltar</Link>}
      <Titulo>Consultas</Titulo>

      {erro && (
        <p className="erro" role="alert">
          {erro}
        </p>
      )}

      {/* A key limpa o formulário quando se muda de paciente */}
      <FormConsulta
        key={pacienteId || "todos"}
        pacienteId={pacienteId}
        pacientes={pacientes}
        ocupado={ocupado}
        onMarcar={marcar}
      />

      {aCarregar && <p>A carregar consultas...</p>}

      {!aCarregar && !carregado && (
        <button type="button" onClick={carregar}>
          Tentar de novo
        </button>
      )}

      {carregado &&
        agruparConsultas(lista).map(({ titulo, itens, vazio }) => (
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
        ))}
    </div>
  );
}