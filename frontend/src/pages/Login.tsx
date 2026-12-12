import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api";
import { useSesion } from "../App";
import type { UsuarioSesion } from "../types";

export default function Login() {
  const { iniciarSesion } = useSesion();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setCargando(true);
    try {
      const data = await api.post<{ token: string; usuario: UsuarioSesion }>("/api/auth/login", {
        email,
        password,
      });
      iniciarSesion(data.usuario, data.token);
      navigate("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error de conexión");
    } finally {
      setCargando(false);
    }
  }

  return (
    <div className="login-contenedor">
      <form className="login-tarjeta" onSubmit={handleSubmit}>
        <h1>HIS <span>Clínica</span></h1>
        <p className="subtitulo">Sistema de Información en Salud · Consulta externa y hospitalización</p>

        {error && <div className="alerta alerta-error">{error}</div>}

        <div className="campo" style={{ marginBottom: "0.9rem" }}>
          <label>Correo electrónico</label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="usuario@clinica.local"
            required
            autoFocus
          />
        </div>
        <div className="campo" style={{ marginBottom: "1.25rem" }}>
          <label>Contraseña</label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            required
          />
        </div>
        <button className="btn btn-primario" style={{ width: "100%" }} disabled={cargando}>
          {cargando ? "Ingresando..." : "Ingresar"}
        </button>
        <p style={{ marginTop: "1rem", fontSize: "0.78rem", color: "var(--texto-suave)", textAlign: "center" }}>
          Demo: admin@clinica.local / admin123
        </p>
      </form>
    </div>
  );
}
