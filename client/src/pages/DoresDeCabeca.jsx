import { useEffect, useState } from "react";
import api from "../api";

const vazio = { data: "", intensidade: 5, duracaoHoras: "", localizacao: "", observacoes: "" };

const porDataDesc = (a, b) => b.data.localeCompare(a.data);
const formatarData = (data) => data.slice(0, 10).split("-").reverse().join("/");

// A key recria o componente ao trocar de paciente
export default function DoresDeCabeca({ patientId }) {
  return <Registos key={patientId} patientId={patientId} />;
}

function Registos({ patientId }) {
  const [lista, setLista] = useState([]);
  const [form, setForm] = useState(vazio);
  const [erro, setErro] = useState("");
  const [aCarregar, setACarregar] = useState(true);
  const [falhouCarga, setFalhouCarga] = useState(false);
  const [aGuardar, setAGuardar] = useState(false);

  useEffect(() => {
    const controle = new AbortController();
    api
      .get("/api/headaches", { params: { patientId }, signal: controle.signal })
      .then(({ data }) => {
        setLista(data);
        setACarregar(false);
      })
      .catch(() => {
        if (controle.signal.aborted) return;
        setErro("Não foi possível carregar os registos.");
        setFalhouCarga(true);
        setACarregar(false);
      });
    return () => controle.abort();
  }, [patientId]);

  const mudar = (e) => {
    const { name, value } = e.target;
    setForm((atual) => ({ ...atual, [name]: value }));
  };

  async function guardar(e) {
    e.preventDefault();
    setErro("");
    setAGuardar(true);
    try {
      const { data: novo } = await api.post("/api/headaches", {
        ...form,
        patientId,
        intensidade: Number(form.intensidade),
        duracaoHoras: form.duracaoHoras === "" ? null : Number(form.duracaoHoras),
      });
      setLista((atual) => [...atual, novo]);
      setForm(vazio);
    } catch {
      setErro("Erro ao guardar o registo.");
    } finally {
      setAGuardar(false);
    }
  }

  async function apagar(id) {
    if (!window.confirm("Apagar este registo?")) return;
    setErro("");
    try {
      await api.delete(`/api/headaches/${encodeURIComponent(id)}`);
      setLista((atual) => atual.filter((h) => h.id !== id));
    } catch {
      setErro("Erro ao apagar o registo.");
    }
  }

  return (
    <section>
      <h2>Dores de cabeça</h2>
      <Grafico registos={lista} />

      <form onSubmit={guardar} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <label>
          Data <input type="date" name="data" value={form.data} onChange={mudar} required />
        </label>
        <label>
          Intensidade: {form.intensidade}{" "}
          <input type="range" name="intensidade" min="0" max="10" value={form.intensidade} onChange={mudar} />
        </label>
        <label>
          Duração (horas){" "}
          <input type="number" name="duracaoHoras" min="0" step="0.5" value={form.duracaoHoras} onChange={mudar} />
        </label>
        <label>
          Localização <input name="localizacao" value={form.localizacao} onChange={mudar} />
        </label>
        <label>
          Observações <textarea name="observacoes" value={form.observacoes} onChange={mudar} />
        </label>
        <button type="submit" disabled={aGuardar || aCarregar}>
          {aGuardar ? "A guardar..." : "Guardar registo"}
        </button>
      </form>

      {erro && <p role="alert" style={{ color: "crimson" }}>{erro}</p>}

      {aCarregar ? (
        <p>A carregar...</p>
      ) : lista.length === 0 ? (
        !falhouCarga && <p>Ainda não há registos.</p>
      ) : (
        <ul>
          {[...lista].sort(porDataDesc).map((h) => (
            <li key={h.id}>
              {formatarData(h.data)}, intensidade {h.intensidade}
              {h.duracaoHoras != null && h.duracaoHoras !== "" && `, ${h.duracaoHoras} h`}
              {h.localizacao && `, ${h.localizacao}`}
              {h.observacoes && `, ${h.observacoes}`}{" "}
              <button type="button" onClick={() => apagar(h.id)}>Apagar</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Grafico({ registos }) {
  const dados = [...registos].sort((a, b) => a.data.localeCompare(b.data)).slice(-20);
  if (dados.length === 0) return null;

  return (
    <figure style={{ margin: "16px 0" }}>
      <figcaption>Intensidade (0 a 10), até aos últimos 20 registos</figcaption>
      <div style={{ display: "flex", alignItems: "flex-end", gap: 4, height: 120, borderBottom: "1px solid #999" }}>
        {dados.map((h) => (
          <div
            key={h.id}
            title={`${formatarData(h.data)}: ${h.intensidade}`}
            style={{ flex: 1, maxWidth: 32, height: `${h.intensidade * 10}%`, background: "#4a6fa5" }}
          />
        ))}
      </div>
      <small>De {formatarData(dados[0].data)} a {formatarData(dados.at(-1).data)}</small>
    </figure>
  );
}