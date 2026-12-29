import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import api from "../api";
import { APP } from "../config";

const VAZIO = {
  patient_code: "",
  full_name: "",
  birth_date: "",
  gender: "não informado",
  phone: "",
};

const GENEROS = ["masculino", "feminino", "outro", "não informado"];

function idade(data) {
  if (!data) return "—";
  const nasc = new Date(data);
  if (isNaN(nasc)) return "—";
  const hoje = new Date();
  let anos = hoje.getFullYear() - nasc.getFullYear();
  const m = hoje.getMonth() - nasc.getMonth();
  if (m < 0 || (m === 0 && hoje.getDate() < nasc.getDate())) anos--;
  return `${anos} anos`;
}

function msgErro(e, padrao) {
  const status = e.response?.status;
  const dados = e.response?.data || {};
  const texto = dados.erro || dados.error || dados.message || padrao;
  return status ? `(${status}) ${texto}` : padrao;
}

export default function Pacientes() {
  const [pacientes, setPacientes] = useState([]);
  const [form, setForm] = useState(VAZIO);
  const [editId, setEditId] = useState(null);
  const [busca, setBusca] = useState("");
  const [carregando, setCarregando] = useState(true);
  const [aGuardar, setAGuardar] = useState(false);
  const [erro, setErro] = useState("");
  const [ok, setOk] = useState("");

  async function carregar() {
    setCarregando(true);
    setErro("");
    try {
      const { data } = await api.get("/api/patients");
      const lista = Array.isArray(data) ? data : data.pacientes || [];
      lista.sort((a, b) =>
        a.patient_code.localeCompare(b.patient_code, undefined, { numeric: true })
      );
      setPacientes(lista);
    } catch (e) {
      setErro(msgErro(e, "Não foi possível carregar os pacientes."));
    } finally {
      setCarregando(false);
    }
  }

  useEffect(() => {
    carregar();
  }, []);

  function alterar(e) {
    setForm({ ...form, [e.target.name]: e.target.value });
  }

  async function guardar(e) {
    e.preventDefault();
    setAGuardar(true);
    setErro("");
    setOk("");
    try {
      if (editId) {
        await api.put(`/api/patients/${editId}`, form);
        setOk("Paciente atualizado.");
      } else {
        await api.post("/api/patients", form);
        setOk("Paciente registado.");
      }
      setForm(VAZIO);
      setEditId(null);
      carregar();
    } catch (e) {
      setErro(msgErro(e, "Não foi possível guardar o paciente."));
    } finally {
      setAGuardar(false);
    }
  }

  function editar(p) {
    setEditId(p.id);
    setForm({
      patient_code: p.patient_code,
      full_name: p.full_name,
      birth_date: p.birth_date ? p.birth_date.slice(0, 10) : "",
      gender: p.gender || "não informado",
      phone: p.phone || "",
    });
    setOk("");
    setErro("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function cancelar() {
    setEditId(null);
    setForm(VAZIO);
  }

  async function remover(p) {
    if (!window.confirm(`Remover o paciente ${p.full_name}?`)) return;
    setErro("");
    setOk("");
    try {
      await api.delete(`/api/patients/${p.id}`);
      setOk("Paciente removido.");
      if (editId === p.id) cancelar();
      carregar();
    } catch (e) {
      setErro(msgErro(e, "Não foi possível remover o paciente."));
    }
  }

  const filtrados = useMemo(() => {
    const t = busca.trim().toLowerCase();
    if (!t) return pacientes;
    const digitos = /^\+?[\d\s]+$/.test(t) ? t.replace(/\D/g, "") : "";
    return pacientes.filter(
      (p) =>
        p.full_name?.toLowerCase().includes(t) ||
        p.patient_code?.toLowerCase().includes(t) ||
        (digitos && p.phone?.includes(digitos))
    );
  }, [pacientes, busca]);

  return (
    <main className="pac">
      <style>{css}</style>

      <header className="pac-topo">
        <h1>Pacientes</h1>
        <p>{pacientes.length} registados</p>
      </header>

      {erro && <div className="pac-msg pac-erro" role="alert">{erro}</div>}
      {ok && <div className="pac-msg pac-ok" role="status">{ok}</div>}

      <section className="pac-grid">
        <form className="pac-form" onSubmit={guardar}>
          <h2>{editId ? "Editar paciente" : "Novo paciente"}</h2>

          <label>
            Código do paciente
            <input name="patient_code" value={form.patient_code} onChange={alterar} required />
          </label>

          <label>
            Nome completo
            <input name="full_name" value={form.full_name} onChange={alterar} required />
          </label>

          <label>
            Data de nascimento
            <input type="date" name="birth_date" value={form.birth_date} onChange={alterar} required />
          </label>

          <label>
            Género
            <select name="gender" value={form.gender} onChange={alterar}>
              {GENEROS.map((g) => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
          </label>

          <label>
            Contacto
            <input
              type="tel"
              name="phone"
              value={form.phone}
              onChange={alterar}
              placeholder="9XX XXX XXX"
            />
          </label>

          <button type="submit" disabled={aGuardar}>
            {aGuardar
              ? "A guardar…"
              : editId
              ? "Guardar alterações"
              : "Registar paciente"}
          </button>

          {editId && (
            <button type="button" className="pac-cancelar" onClick={cancelar}>
              Cancelar
            </button>
          )}
        </form>

        <div className="pac-lista">
          <input
            className="pac-busca"
            type="search"
            placeholder="Procurar por nome, código ou contacto"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
          />

          {carregando ? (
            <p className="pac-vazio">A carregar…</p>
          ) : filtrados.length === 0 ? (
            <p className="pac-vazio">
              {pacientes.length === 0
                ? "Ainda não há pacientes. Regista o primeiro no formulário."
                : "Nenhum paciente corresponde à pesquisa."}
            </p>
          ) : (
            <ul>
              {filtrados.map((p) => (
                <li key={p.id || p.patient_code}>
                  <div>
                    <strong>
                      <Link className="pac-link" to={`/pacientes/${p.id}`}>
                        {p.full_name}
                      </Link>
                    </strong>
                    <span>{p.patient_code}</span>
                    <span>
                      Contacto:{" "}
                      {p.phone ? (
                        <a className="pac-link" href={`tel:+${p.phone}`}>+{p.phone}</a>
                      ) : (
                        "—"
                      )}
                    </span>
                  </div>
                  <div className="pac-meta">
                    <span>{idade(p.birth_date)}</span>
                    <span>{p.gender || "não informado"}</span>
                  </div>
                  <div className="pac-acoes">
                    <button type="button" onClick={() => editar(p)}>Editar</button>
                    <button type="button" onClick={() => remover(p)}>Remover</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </main>
  );
}

const css = `
.pac { max-width: 1000px; margin: 0 auto; padding: 24px 16px 48px; font-family: "Segoe UI", system-ui, sans-serif; color: #17303a; }
.pac-topo { display: flex; align-items: baseline; gap: 12px; margin-bottom: 20px; }
.pac-topo h1 { margin: 0; font-size: 1.8rem; }
.pac-topo p { margin: 0; color: #5b7580; }
.pac-msg { padding: 10px 14px; border-radius: 8px; margin-bottom: 16px; font-size: .95rem; }
.pac-erro { background: #fde8e6; color: #8f2418; }
.pac-ok { background: #e1f4ec; color: #14604a; }
.pac-grid { display: grid; grid-template-columns: 320px 1fr; gap: 24px; align-items: start; }
.pac-form { background: #f1f6f7; border-radius: 12px; padding: 20px; display: flex; flex-direction: column; gap: 14px; }
.pac-form h2 { margin: 0 0 4px; font-size: 1.15rem; }
.pac-form label { display: flex; flex-direction: column; gap: 6px; font-size: .9rem; font-weight: 600; }
.pac input, .pac select { padding: 10px 12px; border: 1px solid #c3d3d8; border-radius: 8px; font-size: 1rem; background: #fff; font-weight: 400; }
.pac input:focus-visible, .pac select:focus-visible, .pac button:focus-visible, .pac-link:focus-visible { outline: 3px solid #1b7f8f; outline-offset: 1px; }
.pac-form button { padding: 12px; border: 0; border-radius: 8px; background: #0f6b7a; color: #fff; font-size: 1rem; font-weight: 600; cursor: pointer; }
.pac-form button:disabled { opacity: .6; cursor: wait; }
.pac-form .pac-cancelar { background: #fff; color: #17303a; border: 1px solid #c3d3d8; }
.pac-busca { width: 100%; box-sizing: border-box; margin-bottom: 12px; }
.pac-lista ul { list-style: none; margin: 0; padding: 0; border-top: 1px solid #dbe6e9; }
.pac-lista li { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 14px 4px; border-bottom: 1px solid #dbe6e9; }
.pac-lista li > div:first-child { flex: 1; }
.pac-lista li div { display: flex; flex-direction: column; gap: 2px; }
.pac-lista li span { color: #5b7580; font-size: .88rem; }
.pac-link { color: #0f6b7a; text-decoration: none; }
.pac-link:hover { text-decoration: underline; }
.pac-meta { text-align: right; }
.pac-lista .pac-acoes { flex-direction: row; gap: 8px; }
.pac-acoes button { padding: 6px 12px; border: 1px solid #c3d3d8; border-radius: 6px; background: #fff; color: #17303a; cursor: pointer; font-size: .85rem; }
.pac-acoes button:last-child { color: #8f2418; border-color: #e6b8b2; }
.pac-vazio { color: #5b7580; padding: 24px 0; }
@media (max-width: 760px) {
  .pac-grid { grid-template-columns: 1fr; }
  .pac-lista li { flex-wrap: wrap; }
}
`;