import { useEffect, useState } from "react";
import api from "../api";
import { APP } from "../config";
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip } from "recharts";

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

     <style>{`
  body { background: #eef3f4; color: #17313a; font-family: system-ui, sans-serif; padding: 16px; }
  .registo-form, .registo-form ~ ul { box-sizing: border-box; max-width: 480px; margin: 16px auto; }
  .registo-form { display: flex; flex-direction: column; gap: 16px; padding: 24px; background: #fff; border-radius: 12px; }
  .registo-form label { display: flex; flex-direction: column; gap: 6px; font-weight: 600; }
  .registo-form input, .registo-form textarea { box-sizing: border-box; width: 100%; padding: 10px; font: inherit; border: 1px solid #9fb6bc; border-radius: 8px; }
  .registo-form input[type="range"] { padding: 0; border:0 ; accent-color: #0f6e78; }
  .registo-form button { padding: 12px; font: inherit; font-weight: 600; color: #fff; background: #0f6e78; border: 0; border-radius: 8px; cursor: pointer; }
  .registo-form ~ ul { padding: 0; list-style: none; }
  .registo-form ~ ul li { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 8px; padding: 12px; background: #fff; border-radius: 8px; }
`}</style>

<form onSubmit={guardar} className="registo-form">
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
  <button type="submit">Guardar registo</button>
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