import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import api from "../api";
import Consultas from "./Consultas";
import DoresDeCabeca from "./DoresDeCabeca";
import { APP } from "../config";

export default function PacienteDetalhe() {
  const { id } = useParams();
  const [paciente, setPaciente] = useState(null);
  const [notas, setNotas] = useState([]);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [erro, setErro] = useState(""); // erro ao carregar a página
  const [erroNota, setErroNota] = useState(""); // erro ao guardar/apagar
  const [aGuardar, setAGuardar] = useState(false);

  async function carregar() {
    try {
      const [p, n] = await Promise.all([
        api.get(`/api/patients/${id}`),
        api.get(`/api/patients/${id}/notes`),
      ]);
      setPaciente(p.data);
      setNotas(n.data);
      setErro("");
    } catch {
      setErro("Não foi possível carregar o paciente.");
    }
  }

  useEffect(() => {
    carregar();
  }, [id]);

  async function adicionar(e) {
    e.preventDefault();
    setErroNota("");
    setAGuardar(true);
    try {
      await api.post(`/api/patients/${id}/notes`, { title, content });
      setTitle("");
      setContent("");
      await carregar();
    } catch {
      setErroNota("Erro ao guardar a nota.");
    } finally {
      setAGuardar(false);
    }
  }

  async function apagar(noteId) {
    if (!window.confirm("Apagar esta nota?")) return;
    setErroNota("");
    try {
      await api.delete(`/api/patients/${id}/notes/${noteId}`);
      await carregar();
    } catch {
      setErroNota("Erro ao apagar a nota.");
    }
  }

  if (erro) return <p>{erro}</p>;
  if (!paciente) return <p>A carregar...</p>;

  return (
    <main style={{ maxWidth: 800, margin: "0 auto", padding: 16 }}>
      <Link to="/pacientes">&larr; Voltar</Link>
      <h1>{paciente.full_name}</h1>
      <p>
        Código: {paciente.patient_code} | Género: {paciente.gender} | Nascimento:{" "}
        {String(paciente.birth_date).slice(0, 10)}
      </p>

      <h2>Nova nota do {""}
        {APP.pessoa.toLowerCase()}</h2>
      <form
        onSubmit={adicionar}
        style={{ display: "flex", flexDirection: "column", gap: 8 }}
      >
        <input
          placeholder="Título"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
        />
        <textarea
          placeholder="Conteúdo"
          rows={4}
          value={content}
          onChange={(e) => setContent(e.target.value)}
        />
        <button type="submit" disabled={aGuardar}>
          {aGuardar ? "A guardar..." : "Guardar nota"}
        </button>
      </form>
      {erroNota && <p style={{ color: "crimson" }}>{erroNota}</p>}

      <h2>Notas ({notas.length})</h2>
      {notas.map((n) => (
        <div key={n.id} style={{ borderBottom: "1px solid #ddd", padding: "10px 0" }}>
          <strong>{n.title}</strong>{" "}
          <small>{new Date(n.created_at).toLocaleString("pt-PT")}</small>
          <p style={{ whiteSpace: "pre-wrap" }}>{n.content}</p>
          <button onClick={() => apagar(n.id)}>Apagar</button>
        </div>
      ))}

      <Consultas pacienteId={id} />
      <DoresDeCabeca patientId={id} />
    </main>
  );
}