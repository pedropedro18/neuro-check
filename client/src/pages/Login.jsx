import { useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../api";
import { APP } from "../config";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [erro, setErro] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  async function handleSubmit(e) {
    e.preventDefault();
    setErro("");
    setLoading(true);
    try {
      const { data } = await api.post("/api/auth/login", { email, password });
      sessionStorage.setItem("token", data.token);
      sessionStorage.setItem("utilizador", JSON.stringify(data.utilizador));
      navigate("/pacientes");
    } catch (err) {
      setErro(err.response?.data?.erro || "Não foi possível conectar ao servidor.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="login">
      <style>{css}</style>
      <form className="login-cartao" onSubmit={handleSubmit}>
        <h1>{APP.nome}</h1>
        <p>Entre na sua conta</p>

        <label>
          E-mail
          <input
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </label>

        <label>
          Senha
          <input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </label>

        {erro && <div className="login-erro" role="alert">{erro}</div>}

        <button type="submit" disabled={loading}>
          {loading ? "A entrar..." : "Entrar"}
        </button>
      </form>
    </main>
  );
}

const css = `
.login { min-height: 90vh; display: flex; align-items: center; justify-content: center; padding: 16px; font-family: "Segoe UI", system-ui, sans-serif; color: #17303a; }
.login-cartao { width: 100%; max-width: 360px; box-sizing: border-box; display: flex; flex-direction: column; gap: 14px; padding: 32px 24px; background: #fff; border: 1px solid #dbe6e9; border-radius: 14px; box-shadow: 0 10px 30px rgba(15,107,122,.15); }
.login-cartao h1 { margin: 0; font-family: inherit; font-size: 1.9rem; text-align: center; color: #0f6b7a; }
.login-cartao p { margin: 0 0 6px; text-align: center; color: #5b7580; }
.login-cartao label { display: flex; flex-direction: column; gap: 6px; font-size: .9rem; font-weight: 600; text-align: left; }
.login-cartao input { padding: 12px; border: 1px solid #c3d3d8; border-radius: 8px; font-size: 1rem; }
.login-cartao input:focus-visible, .login-cartao button:focus-visible { outline: 3px solid #1b7f8f; outline-offset: 1px; }
.login-cartao button { padding: 12px; border: 0; border-radius: 8px; background: #0f6b7a; color: #fff; font-size: 1rem; font-weight: 600; cursor: pointer; }
.login-cartao button:disabled { opacity: .6; cursor: wait; }
.login-erro { padding: 10px 12px; border-radius: 8px; background: #fde8e6; color: #8f2418; font-size: .9rem; }
`;