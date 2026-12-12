import { Fragment, useEffect, useState } from "react";
import { api } from "../api";
import { usePermiso } from "../App";
import type { Profesional } from "../types";
import FirmaCanvas from "../components/FirmaCanvas";

interface Usuario {
  id: string;
  email: string;
  nombreCompleto: string;
  rol: string;
  activo: boolean;
  profesionalId?: string | null;
  profesional?: { nombres: string; apellidos: string; especialidad?: string } | null;
}

interface FirmaUsuario {
  usuario: Usuario;
  dataUrl: string | null;
}

const ROLES: { valor: string; etiqueta: string; descripcion: string }[] = [
  { valor: "ADMIN", etiqueta: "Administrador", descripcion: "Acceso total al sistema" },
  { valor: "MEDICO", etiqueta: "Médico", descripcion: "Ve su agenda y crea historia clínica" },
  { valor: "ENFERMERO", etiqueta: "Enfermero(a)", descripcion: "Apoyo asistencial y signos vitales" },
  { valor: "ADMISIONISTA", etiqueta: "Recepción / Admisiones", descripcion: "Crea pacientes, agenda citas y admisiones" },
  { valor: "FACTURADOR", etiqueta: "Facturación", descripcion: "Crea, emite facturas y descarga RIPS" },
];

const ROL_BADGE: Record<string, string> = {
  ADMIN: "badge-rojo",
  MEDICO: "badge-azul",
  ENFERMERO: "badge-verde",
  ADMISIONISTA: "badge-ambar",
  FACTURADOR: "badge-gris",
};

const FORM_INICIAL = {
  email: "",
  password: "",
  nombreCompleto: "",
  rol: "ADMISIONISTA",
  profesionalId: "",
};

const PROF_NUEVO_INICIAL = { numeroDocumento: "", registroMedico: "", especialidad: "" };

export default function Usuarios() {
  const esAdmin = usePermiso("ADMIN");
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [profesionales, setProfesionales] = useState<Profesional[]>([]);
  const [mostrarForm, setMostrarForm] = useState(false);
  const [form, setForm] = useState(FORM_INICIAL);
  const [error, setError] = useState("");
  const [exito, setExito] = useState("");
  const [firmaActiva, setFirmaActiva] = useState<FirmaUsuario | null>(null);
  const [firmaData, setFirmaData] = useState<string | null>(null);

  // Nuevo: modo de vinculación del profesional al crear un usuario médico
  const [modoProf, setModoProf] = useState<"existente" | "nuevo">("existente");
  const [profNuevo, setProfNuevo] = useState(PROF_NUEVO_INICIAL);
  // Vinculación posterior de médicos sin vincular
  const [vinculandoId, setVinculandoId] = useState<string | null>(null);

  async function cargar() {
    try {
      const [u, p] = await Promise.all([
        api.get<Usuario[]>("/api/usuarios"),
        api.get<Profesional[]>("/api/profesionales"),
      ]);
      setUsuarios(u);
      setProfesionales(p);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error cargando usuarios");
    }
  }

  useEffect(() => {
    if (esAdmin) cargar();
  }, [esAdmin]);

  async function crearUsuario(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setExito("");
    try {
      await api.post("/api/usuarios", {
        ...form,
        profesionalId: form.profesionalId || undefined,
        ...(form.rol === "MEDICO" && modoProf === "nuevo" && profNuevo.numeroDocumento.trim() !== "" && {
          profesionalNuevo: profNuevo,
        }),
      });
      setExito(`Usuario ${form.nombreCompleto} creado con rol ${form.rol}`);
      setForm(FORM_INICIAL);
      setProfNuevo(PROF_NUEVO_INICIAL);
      setModoProf("existente");
      setMostrarForm(false);
      cargar();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error creando usuario");
    }
  }

  // Vincular (o crear+vincular) un profesional a un usuario médico existente
  async function vincularProfesional(u: Usuario, modo: "existente" | "nuevo", data: { profesionalId?: string; profesionalNuevo?: { numeroDocumento: string; registroMedico?: string; especialidad?: string } }) {
    setError("");
    setExito("");
    try {
      let profesionalId = data.profesionalId;
      if (modo === "nuevo" && data.profesionalNuevo) {
        const partes = u.nombreCompleto.trim().split(/\s+/);
        const nuevo = await api.post<{ id: string }>("/api/profesionales", {
          numeroDocumento: data.profesionalNuevo.numeroDocumento,
          nombres: partes.slice(0, Math.ceil(partes.length / 2)).join(" "),
          apellidos: partes.slice(Math.ceil(partes.length / 2)).join(" "),
          registroMedico: data.profesionalNuevo.registroMedico,
          especialidad: data.profesionalNuevo.especialidad,
        });
        profesionalId = nuevo.id;
      }
      await api.patch(`/api/usuarios/${u.id}`, { profesionalId });
      setExito(`Profesional vinculado a ${u.nombreCompleto} — ya puede aparecer en la agenda`);
      setVinculandoId(null);
      cargar();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error vinculando profesional");
    }
  }

  async function toggleActivo(u: Usuario) {
    try {
      await api.patch(`/api/usuarios/${u.id}/activo`, { activo: !u.activo });
      cargar();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error actualizando");
    }
  }

  async function cambiarRol(id: string, rol: string) {
    try {
      await api.patch(`/api/usuarios/${id}`, { rol });
      setExito("Rol actualizado");
      cargar();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error cambiando rol");
    }
  }

  if (!esAdmin) {
    return <div className="alerta alerta-error">⛔ Este módulo es exclusivo del administrador.</div>;
  }

  async function abrirFirma(u: Usuario) {
    setError("");
    setExito("");
    try {
      const prof = await api.get<Profesional[]>(`/api/profesionales`)
        .then((lista) => lista.find((p) => p.id === u.profesionalId));
      if (!prof) {
        setError("Este usuario no está vinculado a un profesional");
        return;
      }
      setFirmaActiva({ usuario: u, dataUrl: prof.firmaBase64 ?? null });
      setFirmaData(null);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error cargando la firma");
    }
  }

  async function guardarFirma() {
    if (!firmaActiva?.usuario.profesionalId) return;
    try {
      await api.patch(`/api/profesionales/${firmaActiva.usuario.profesionalId}/firma`, {
        firmaBase64: firmaData ?? undefined,
      });
      setExito(`Firma de ${firmaActiva.usuario.nombreCompleto} actualizada — aparecerá en las historias clínicas impresas`);
      setFirmaActiva(null);
      setFirmaData(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error guardando la firma");
    }
  }

  return (
    <div>
      <h1>Gestión de usuarios</h1>
      <p className="descripcion">Crear usuarios del sistema y asignarles sus permisos por rol</p>

      {error && <div className="alerta alerta-error">{error}</div>}
      {exito && <div className="alerta alerta-exito">{exito}</div>}

      <div className="barra-acciones">
        <button className="btn btn-primario" onClick={() => setMostrarForm(!mostrarForm)}>
          {mostrarForm ? "✕ Cancelar" : "+ Nuevo usuario"}
        </button>
      </div>

      {firmaActiva && (
        <div className="tarjeta">
          <h2>✍️ Firma del profesional — {firmaActiva.usuario.nombreCompleto}</h2>
          {firmaActiva.dataUrl && (
            <div style={{ marginBottom: "0.8rem" }}>
              <p style={{ fontSize: "0.85rem", color: "var(--texto-suave)", marginBottom: "0.3rem" }}>Firma actual:</p>
              <img src={firmaActiva.dataUrl} alt="Firma actual" style={{ height: "70px", border: "1px solid var(--borde)", borderRadius: "6px", background: "#fff" }} />
            </div>
          )}
          <p style={{ fontSize: "0.85rem", color: "var(--texto-suave)", marginBottom: "0.4rem" }}>
            Dibuje la nueva firma (se estampará en la historia clínica impresa):
          </p>
          <FirmaCanvas onChange={setFirmaData} />
          <div className="btn-fila">
            <button className="btn btn-primario" disabled={!firmaData} onClick={guardarFirma}>💾 Guardar firma</button>
            <button className="btn btn-secundario" onClick={() => setFirmaActiva(null)}>Cancelar</button>
          </div>
        </div>
      )}

      {mostrarForm && (
        <div className="tarjeta">
          <h2>Crear usuario</h2>
          <form onSubmit={crearUsuario}>
            <div className="form-grid">
              <div className="campo">
                <label>Nombre completo *</label>
                <input value={form.nombreCompleto} onChange={(e) => setForm({ ...form, nombreCompleto: e.target.value })} required placeholder="Ej: Laura Fernández" />
              </div>
              <div className="campo">
                <label>Correo electrónico *</label>
                <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required placeholder="usuario@clinica.com" />
              </div>
              <div className="campo">
                <label>Contraseña inicial * (mín. 8 caracteres)</label>
                <input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required minLength={8} />
              </div>
              <div className="campo">
                <label>Rol / Permisos *</label>
                <select value={form.rol} onChange={(e) => setForm({ ...form, rol: e.target.value })}>
                  {ROLES.map((r) => (
                    <option key={r.valor} value={r.valor}>{r.etiqueta}</option>
                  ))}
                </select>
                <small style={{ color: "var(--texto-suave)" }}>
                  {ROLES.find((r) => r.valor === form.rol)?.descripcion}
                </small>
              </div>
              {form.rol === "MEDICO" && (
                <div className="campo ancho-completo">
                  <label>Profesional de la salud (requerido para atender y aparecer en la agenda)</label>
                  <div style={{ display: "flex", gap: "1rem", marginBottom: "0.5rem", fontSize: "0.88rem" }}>
                    <label style={{ display: "flex", gap: "0.3rem", alignItems: "center", cursor: "pointer" }}>
                      <input type="radio" checked={modoProf === "nuevo"} onChange={() => setModoProf("nuevo")} />
                      Crear nuevo profesional
                    </label>
                    <label style={{ display: "flex", gap: "0.3rem", alignItems: "center", cursor: "pointer" }}>
                      <input type="radio" checked={modoProf === "existente"} onChange={() => setModoProf("existente")} />
                      Vincular uno existente
                    </label>
                  </div>
                  {modoProf === "existente" ? (
                    <select value={form.profesionalId} onChange={(e) => setForm({ ...form, profesionalId: e.target.value })}>
                      <option value="">Seleccione el profesional...</option>
                      {profesionales.map((p) => (
                        <option key={p.id} value={p.id}>{p.nombres} {p.apellidos} — {p.especialidad || "General"}</option>
                      ))}
                    </select>
                  ) : (
                    <div className="form-grid">
                      <div className="campo">
                        <label>Documento del profesional *</label>
                        <input value={profNuevo.numeroDocumento} onChange={(e) => setProfNuevo({ ...profNuevo, numeroDocumento: e.target.value })} required />
                      </div>
                      <div className="campo">
                        <label>Registro médico</label>
                        <input value={profNuevo.registroMedico} onChange={(e) => setProfNuevo({ ...profNuevo, registroMedico: e.target.value })} placeholder="Ej: RM-12345" />
                      </div>
                      <div className="campo">
                        <label>Especialidad</label>
                        <input value={profNuevo.especialidad} onChange={(e) => setProfNuevo({ ...profNuevo, especialidad: e.target.value })} placeholder="Ej: Psiquiatría" />
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
            <div className="btn-fila">
              <button type="submit" className="btn btn-primario">Crear usuario</button>
            </div>
          </form>
        </div>
      )}

      <div className="tarjeta">
        <h2>Usuarios del sistema ({usuarios.length})</h2>
        {usuarios.length === 0 ? (
          <p className="vacio">No hay usuarios</p>
        ) : (
          <div className="tabla-contenedor">
            <table className="tabla">
              <thead>
                <tr>
                  <th>Nombre</th>
                  <th>Email</th>
                  <th>Rol</th>
                  <th>Profesional vinculado</th>
                  <th>Estado</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {usuarios.map((u) => (
                  <Fragment key={u.id}>
                  <tr style={{ opacity: u.activo ? 1 : 0.5 }}>
                    <td>{u.nombreCompleto}</td>
                    <td>{u.email}</td>
                    <td>
                      <select
                        value={u.rol}
                        onChange={(e) => cambiarRol(u.id, e.target.value)}
                        style={{ padding: "0.25rem 0.4rem", borderRadius: "6px", border: "1px solid var(--borde)" }}
                      >
                        {ROLES.map((r) => (
                          <option key={r.valor} value={r.valor}>{r.etiqueta}</option>
                        ))}
                      </select>{" "}
                      <span className={`badge ${ROL_BADGE[u.rol]}`}>{u.rol}</span>
                    </td>
                    <td>
                      {u.profesional
                        ? `${u.profesional.nombres} ${u.profesional.apellidos}`
                        : u.rol === "MEDICO"
                          ? (
                            <>
                              <span className="badge badge-rojo">⚠️ Sin vincular</span>{" "}
                              <button className="btn btn-teal btn-pequeno" onClick={() => setVinculandoId(vinculandoId === u.id ? null : u.id)}>
                                🔗 Vincular
                              </button>
                            </>
                          )
                          : "—"}
                    </td>
                    <td>
                      <span className={`badge ${u.activo ? "badge-verde" : "badge-gris"}`}>
                        {u.activo ? "Activo" : "Inactivo"}
                      </span>
                    </td>
                    <td>
                      {u.profesionalId && (
                        <button className="btn btn-secundario btn-pequeno" onClick={() => abrirFirma(u)}>✍️ Firma</button>
                      )}{" "}
                      <button
                        className={`btn btn-pequeno ${u.activo ? "btn-peligro" : "btn-teal"}`}
                        onClick={() => toggleActivo(u)}
                      >
                        {u.activo ? "Desactivar" : "Reactivar"}
                      </button>
                    </td>
                  </tr>
                  {/* Panel de vinculación para médicos sin profesional */}
                  {vinculandoId === u.id && (
                    <tr>
                      <td colSpan={6} style={{ background: "#f8fafc" }}>
                        <VinculacionProfesional
                          usuario={u}
                          profesionales={profesionales}
                          onVincular={(modo, data) => vincularProfesional(u, modo, data)}
                          onCancelar={() => setVinculandoId(null)}
                        />
                      </td>
                    </tr>
                  )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="tarjeta">
        <h2>📋 Matriz de permisos por rol</h2>
        <table className="tabla">
          <thead>
            <tr>
              <th>Módulo</th>
              <th>Admin</th>
              <th>Médico</th>
              <th>Recepción</th>
              <th>Facturación</th>
            </tr>
          </thead>
          <tbody>
            <tr><td>Crear paciente</td><td>✅</td><td>❌</td><td>✅</td><td>❌</td></tr>
            <tr><td>Editar / eliminar paciente</td><td>✅</td><td>❌</td><td>❌</td><td>❌</td></tr>
            <tr><td>Ver pacientes</td><td>✅</td><td>✅</td><td>✅</td><td>✅</td></tr>
            <tr><td>Programar citas</td><td>✅</td><td>❌</td><td>✅</td><td>❌</td></tr>
            <tr><td>Ver agenda</td><td>✅ (todas)</td><td>✅ (solo las suyas)</td><td>✅ (todas)</td><td>❌</td></tr>
            <tr><td>Crear historia clínica</td><td>✅</td><td>✅</td><td>❌</td><td>❌</td></tr>
            <tr><td>Admisiones y censo de camas</td><td>✅</td><td>✅ (ver)</td><td>✅</td><td>❌</td></tr>
            <tr><td>Facturar y emitir RIPS</td><td>✅</td><td>❌</td><td>❌</td><td>✅</td></tr>
            <tr><td>Gestionar usuarios</td><td>✅</td><td>❌</td><td>❌</td><td>❌</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Panel inline para vincular (o crear+vincular) un profesional a un médico
// ---------------------------------------------------------------------------
function VinculacionProfesional({
  usuario,
  profesionales,
  onVincular,
  onCancelar,
}: {
  usuario: Usuario;
  profesionales: Profesional[];
  onVincular: (modo: "existente" | "nuevo", data: { profesionalId?: string; profesionalNuevo?: { numeroDocumento: string; registroMedico?: string; especialidad?: string } }) => void;
  onCancelar: () => void;
}) {
  const [modo, setModo] = useState<"existente" | "nuevo">("existente");
  const [profId, setProfId] = useState("");
  const [doc, setDoc] = useState("");
  const [registro, setRegistro] = useState("");
  const [especialidad, setEspecialidad] = useState("");

  const disponibles = profesionales.filter((p) => p.id !== usuario.profesionalId);

  return (
    <div style={{ padding: "0.4rem 0" }}>
      <strong style={{ fontSize: "0.9rem" }}>🔗 Vincular profesional a {usuario.nombreCompleto}</strong>
      <div style={{ display: "flex", gap: "1rem", margin: "0.5rem 0", fontSize: "0.88rem" }}>
        <label style={{ display: "flex", gap: "0.3rem", alignItems: "center", cursor: "pointer" }}>
          <input type="radio" checked={modo === "existente"} onChange={() => setModo("existente")} />
          Existente
        </label>
        <label style={{ display: "flex", gap: "0.3rem", alignItems: "center", cursor: "pointer" }}>
          <input type="radio" checked={modo === "nuevo"} onChange={() => setModo("nuevo")} />
          Crear nuevo
        </label>
      </div>
      {modo === "existente" ? (
        <select value={profId} onChange={(e) => setProfId(e.target.value)} style={{ minWidth: "320px", padding: "0.4rem", borderRadius: "6px", border: "1px solid var(--borde)" }}>
          <option value="">Seleccione...</option>
          {disponibles.map((p) => (
            <option key={p.id} value={p.id}>{p.nombres} {p.apellidos} — {p.especialidad || "General"}</option>
          ))}
        </select>
      ) : (
        <div className="form-grid">
          <div className="campo">
            <label>Documento *</label>
            <input value={doc} onChange={(e) => setDoc(e.target.value)} />
          </div>
          <div className="campo">
            <label>Registro médico</label>
            <input value={registro} onChange={(e) => setRegistro(e.target.value)} />
          </div>
          <div className="campo">
            <label>Especialidad</label>
            <input value={especialidad} onChange={(e) => setEspecialidad(e.target.value)} />
          </div>
        </div>
      )}
      <div className="btn-fila" style={{ marginTop: "0.5rem" }}>
        <button
          className="btn btn-primario btn-pequeno"
          disabled={modo === "existente" ? !profId : doc.trim() === ""}
          onClick={() =>
            onVincular(modo, modo === "existente" ? { profesionalId: profId } : { profesionalNuevo: { numeroDocumento: doc, registroMedico: registro || undefined, especialidad: especialidad || undefined } })
          }
        >
          Vincular
        </button>
        <button className="btn btn-secundario btn-pequeno" onClick={onCancelar}>Cancelar</button>
      </div>
    </div>
  );
}
