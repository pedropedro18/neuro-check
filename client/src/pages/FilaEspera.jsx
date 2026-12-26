import { useCallback, useEffect, useState } from "react";
import "./FilaEspera.css";

const API = import.meta.env.VITE_API_URL || "http://localhost:5000";

async function pedir(caminho, method = "GET", body) {
  const r = await fetch(API + caminho, {
    method,
    headers: {
      "Content-Type": "application/json",
      // ajuste se o Login.jsx guardar o token com outro nome
      Authorization: `Bearer ${localStorage.getItem("token")}`,
    },
    body: body && JSON.stringify(body),
  });
  const dados = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(dados.error || dados.erro || "Pedido falhou");
  return dados;
}

const dia = (d) => new Date(d).toLocaleDateString("en-CA", { timeZone: "Africa/Luanda" });
const hora = (d) =>
  new Date(d).toLocaleTimeString("pt-PT", {
    timeZone: "Africa/Luanda", hour: "2-digit", minute: "2-digit",
  });

export default function FilaEspera() {
  const [fila, setFila] = useState([]);
  const [agendadas, setAgendadas] = useState([]);
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);

  const carregar = useCallback(async () => {
    const [f, c] = await Promise.all([pedir("/api/fila"), pedir("/api/appointments")]);
    setFila(f);
    setAgendadas(
      c.filter((a) => a.status === "agendada" && dia(a.scheduled_at) === dia(new Date()))
    );
  }, []);

  useEffect(() => {
    const atualizar = () => carregar().catch((e) => setErro(e.message));
    atualizar();
    const id = setInterval(atualizar, 60000);
    return () => clearInterval(id);
  }, [carregar]);

  async function agir(caminho, method, body) {
    setOcupado(true);
    setErro("");
    try {
      await pedir(caminho, method, body);
      await carregar();
    } catch (e) {
      setErro(e.message);
    } finally {
      setOcupado(false);
    }
  }

  const emAtendimento = fila.filter((a) => a.status === "em_atendimento");
  const emEspera = fila.filter((a) => a.status === "em_espera");

  return (
    <main className="fila">
      <h1>Fila de espera</h1>
      {erro && <p className="erro" role="alert">{erro}</p>}

      <button
        className="chamar"
        disabled={ocupado || emEspera.length === 0}
        onClick={() => agir("/api/fila/proximo", "POST")}
      >
        Chamar próximo
      </button>

      <h2>Em atendimento</h2>
      {emAtendimento.length === 0 && <p>Nenhum paciente em atendimento.</p>}
      <ul>
        {emAtendimento.map((a) => (
          <li key={a.id} className="atual">
            <span>{a.full_name}</span>
            <button disabled={ocupado}
              onClick={() => agir(`/api/appointments/${a.id}`, "PATCH", { status: "realizada" })}>
              Concluir consulta
            </button>
          </li>
        ))}
      </ul>

      <h2>Em espera ({emEspera.length})</h2>
      {emEspera.length === 0 && <p>A fila está vazia.</p>}
      <ol>
        {emEspera.map((a) => (
          <li key={a.id} className={a.urgente ? "urgente" : ""}>
            <span>
              {a.full_name}
              <small>Chegou às {hora(a.chegada_em)}{a.urgente && " (urgente)"}</small>
            </span>
          </li>
        ))}
      </ol>

      <h2>Marcados para hoje</h2>
      {agendadas.length === 0 && <p>Não há pacientes por chegar.</p>}
      <ul>
        {agendadas.map((a) => (
          <li key={a.id}>
            <span>
              {a.full_name}
              <small>Marcado para as {hora(a.scheduled_at)}</small>
            </span>
            <div>
              <button disabled={ocupado}
                onClick={() => agir(`/api/fila/${a.id}/chegada`, "POST", { urgente: false })}>
                Chegou
              </button>
              <button disabled={ocupado} className="alerta"
                onClick={() => agir(`/api/fila/${a.id}/chegada`, "POST", { urgente: true })}>
                Urgente
              </button>
            </div>
          </li>
        ))}
      </ul>
    </main>
  );
}