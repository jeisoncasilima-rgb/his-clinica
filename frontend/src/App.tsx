import { BrowserRouter, Routes, Route, NavLink, Navigate, useNavigate } from "react-router-dom";
import { createContext, useContext, useState, type ReactNode } from "react";
import { getToken, setToken } from "./api";
import type { UsuarioSesion } from "./types";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import Pacientes from "./pages/Pacientes";
import Agenda from "./pages/Agenda";
import Admisiones from "./pages/Admisiones";
import AtencionForm from "./pages/AtencionForm";
import Facturacion from "./pages/Facturacion";
import Usuarios from "./pages/Usuarios";
import Auditoria from "./pages/Auditoria";
import HistoriaPrint from "./pages/HistoriaPrint";
import Cartera from "./pages/Cartera";
import Indicadores from "./pages/Indicadores";
import Turnos from "./pages/Turnos";
import Pantalla from "./pages/Pantalla";

export type Rol = "ADMIN" | "MEDICO" | "ENFERMERO" | "ADMISIONISTA" | "FACTURADOR";

// ---------- Contexto de sesión ----------
interface SesionCtx {
  usuario: UsuarioSesion | null;
  iniciarSesion: (u: UsuarioSesion, token: string) => void;
  cerrarSesion: () => void;
}

const SesionContext = createContext<SesionCtx>(null as unknown as SesionCtx);
export const useSesion = () => useContext(SesionContext);

/** Verifica si el usuario actual tiene uno de los roles indicados */
export function usePermiso(...roles: Rol[]): boolean {
  const { usuario } = useSesion();
  return !!usuario && roles.includes(usuario.rol);
}

// Definición centralizada de permisos por módulo
export const PERMISOS: Record<string, Rol[]> = {
  dashboard: ["ADMIN", "MEDICO", "ENFERMERO", "ADMISIONISTA", "FACTURADOR"],
  pacientes: ["ADMIN", "MEDICO", "ADMISIONISTA", "FACTURADOR"],
  agenda: ["ADMIN", "MEDICO", "ADMISIONISTA"],
  admisiones: ["ADMIN", "MEDICO", "ADMISIONISTA"],
  facturacion: ["ADMIN", "FACTURADOR"],
  usuarios: ["ADMIN"],
  auditoria: ["ADMIN"],
  cartera: ["ADMIN", "FACTURADOR"],
  indicadores: ["ADMIN"],
  turnos: ["ADMIN", "ADMISIONISTA", "MEDICO", "FACTURADOR", "ENFERMERO"],
  pantalla: ["ADMIN", "ADMISIONISTA", "MEDICO", "FACTURADOR", "ENFERMERO"],
};

function Layout({ children }: { children: ReactNode }) {
  const { usuario, cerrarSesion } = useSesion();
  const navigate = useNavigate();

  const todosLosEnlaces = [
    { to: "/", icono: "📊", texto: "Panel", permiso: "dashboard" },
    { to: "/pacientes", icono: "🧑‍🤝‍🧑", texto: "Pacientes", permiso: "pacientes" },
    { to: "/agenda", icono: "📅", texto: "Agenda", permiso: "agenda" },
    { to: "/turnos", icono: "🎟️", texto: "Turnos", permiso: "turnos" },
    { to: "/pantalla", icono: "📺", texto: "Pantalla sala", permiso: "pantalla" },
    { to: "/admisiones", icono: "🛏️", texto: "Admisiones", permiso: "admisiones" },
    { to: "/facturacion", icono: "🧾", texto: "Facturación", permiso: "facturacion" },
    { to: "/cartera", icono: "🏦", texto: "Cartera", permiso: "cartera" },
    { to: "/indicadores", icono: "📈", texto: "Indicadores", permiso: "indicadores" },
    { to: "/usuarios", icono: "🔐", texto: "Usuarios", permiso: "usuarios" },
    { to: "/auditoria", icono: "📜", texto: "Auditoría", permiso: "auditoria" },
  ];

  // Mostrar solo los módulos permitidos para el rol del usuario
  const enlaces = todosLosEnlaces.filter(
    (e) => usuario && PERMISOS[e.permiso]?.includes(usuario.rol)
  );

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="logo">
          HIS <span>Clínica</span>
          <small>Sistema de información en salud</small>
        </div>
        <nav>
          {enlaces.map((e) => (
            <NavLink key={e.to} to={e.to} end={e.to === "/"} className={({ isActive }) => (isActive ? "activo" : "")}>
              <span>{e.icono}</span> {e.texto}
            </NavLink>
          ))}
        </nav>
        <div className="usuario-info">
          <div className="avatar">
            {usuario?.nombreCompleto
              .split(" ")
              .filter(Boolean)
              .slice(0, 2)
              .map((p) => p[0])
              .join("")
              .toUpperCase()}
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {usuario?.nombreCompleto}
            </div>
            <div className="rol">{usuario?.rol}</div>
          </div>
          <button
            className="btn-salir"
            onClick={() => {
              cerrarSesion();
              navigate("/login");
            }}
          >
            ⏻
          </button>
        </div>
      </aside>
      <main className="contenido">{children}</main>
    </div>
  );
}

function RutaProtegida({ children }: { children: ReactNode }) {
  const { usuario } = useSesion();
  if (!usuario) return <Navigate to="/login" replace />;
  return <Layout>{children}</Layout>;
}

export default function App() {
  const [usuario, setUsuario] = useState<UsuarioSesion | null>(() => {
    const guardado = localStorage.getItem("his_usuario");
    return guardado ? JSON.parse(guardado) : null;
  });

  const iniciarSesion = (u: UsuarioSesion, token: string) => {
    setToken(token);
    localStorage.setItem("his_usuario", JSON.stringify(u));
    setUsuario(u);
  };

  const cerrarSesion = () => {
    setToken(null);
    localStorage.removeItem("his_usuario");
    setUsuario(null);
  };

  // Si hay token pero no usuario en memoria, mantener sesión básica
  if (!usuario && getToken()) {
    // El flujo normal guarda ambos; esto cubre recargas raras
  }

  return (
    <SesionContext.Provider value={{ usuario, iniciarSesion, cerrarSesion }}>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/" element={<RutaProtegida><Dashboard /></RutaProtegida>} />
          <Route path="/pacientes" element={<RutaProtegida><Pacientes /></RutaProtegida>} />
          <Route path="/agenda" element={<RutaProtegida><Agenda /></RutaProtegida>} />
          <Route path="/admisiones" element={<RutaProtegida><Admisiones /></RutaProtegida>} />
          <Route path="/atencion/:admisionId" element={<RutaProtegida><AtencionForm /></RutaProtegida>} />
          <Route path="/facturacion" element={<RutaProtegida><Facturacion /></RutaProtegida>} />
          <Route path="/usuarios" element={<RutaProtegida><Usuarios /></RutaProtegida>} />
          <Route path="/auditoria" element={<RutaProtegida><Auditoria /></RutaProtegida>} />
          <Route path="/historia/:pacienteId" element={<RutaProtegida><HistoriaPrint /></RutaProtegida>} />
          <Route path="/cartera" element={<RutaProtegida><Cartera /></RutaProtegida>} />
          <Route path="/indicadores" element={<RutaProtegida><Indicadores /></RutaProtegida>} />
          <Route path="/turnos" element={<RutaProtegida><Turnos /></RutaProtegida>} />
          {/* Pantalla de la sala: sin sidebar (para TV a pantalla completa) */}
          <Route path="/pantalla" element={<Pantalla />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </SesionContext.Provider>
  );
}
