import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api";
import { usePermiso } from "../App";
import type { Admision, Cama, Paciente } from "../types";
import { nombrePaciente, edad } from "../types";

export default function Admisiones() {
  const navigate = useNavigate();
  const puedeAdmisionar = usePermiso("ADMIN", "ADMISIONISTA");
  const puedeAtender = usePermiso("ADMIN", "MEDICO");
  const puedeCerrarHC = usePermiso("ADMIN", "MEDICO");
  const [camas, setCamas] = useState<Cama[]>([]);
  const [activas, setActivas] = useState<Admision[]>([]);
  const [pacientes, setPacientes] = useState<Paciente[]>([]);
  const [mostrarForm, setMostrarForm] = useState(false);
  const [form, setForm] = useState({ pacienteId: "", tipo: "CONSULTA_EXTERNA", camaId: "", motivoIngreso: "" });
  const [error, setError] = useState("");
  const [exito, setExito] = useState("");

  async function cargar() {
    try {
      const [c, a, p] = await Promise.all([
        api.get<Cama[]>("/api/admisiones/camas/censo"),
        api.get<Admision[]>("/api/admisiones?estado=ACTIVA"),
        api.get<Paciente[]>("/api/pacientes"),
      ]);
      setCamas(c);
      setActivas(a);
      setPacientes(p);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error cargando datos");
    }
  }

  useEffect(() => {
    cargar();
  }, []);

  async function crearAdmision(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setExito("");
    try {
      await api.post("/api/admisiones", {
        pacienteId: form.pacienteId,
        tipo: form.tipo,
        camaId: form.tipo === "HOSPITALIZACION" ? form.camaId || undefined : undefined,
        motivoIngreso: form.motivoIngreso || undefined,
      });
      setExito("Admisión creada correctamente");
      setMostrarForm(false);
      setForm({ pacienteId: "", tipo: "CONSULTA_EXTERNA", camaId: "", motivoIngreso: "" });
      cargar();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error creando admisión");
    }
  }

  async function cerrarHC(id: string) {
    if (!confirm("¿Cerrar la historia clínica?\n\nDespués del cierre no se podrán registrar más notas ni escalas en esta admisión.")) return;
    try {
      await api.post(`/api/admisiones/${id}/cerrar-hc`, {});
      setExito("Historia clínica cerrada");
      cargar();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error cerrando la historia");
    }
  }

  async function egresar(id: string) {
    if (!confirm("¿Confirmar egreso del paciente? Se liberará la cama asignada.")) return;
    try {
      await api.post(`/api/admisiones/${id}/egreso`, {});
      setExito("Egreso realizado correctamente");
      cargar();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error en el egreso");
    }
  }

  const camasDisponibles = camas.filter((c) => c.estado === "DISPONIBLE");

  return (
    <div>
      <h1>Admisiones y hospitalización</h1>
      <p className="descripcion">Censo de camas, ingresos y egresos de pacientes</p>

      {error && <div className="alerta alerta-error">{error}</div>}
      {exito && <div className="alerta alerta-exito">{exito}</div>}

      <div className="barra-acciones">
        {puedeAdmisionar && (
          <button className="btn btn-primario" onClick={() => setMostrarForm(!mostrarForm)}>
            {mostrarForm ? "✕ Cancelar" : "+ Nueva admisión"}
          </button>
        )}
      </div>

      {mostrarForm && (
        <div className="tarjeta">
          <h2>Nueva admisión</h2>
          <form onSubmit={crearAdmision}>
            <div className="form-grid">
              <div className="campo">
                <label>Paciente *</label>
                <select value={form.pacienteId} onChange={(e) => setForm({ ...form, pacienteId: e.target.value })} required>
                  <option value="">Seleccione...</option>
                  {pacientes.map((p) => (
                    <option key={p.id} value={p.id}>
                      {nombrePaciente(p)} — {p.tipoDocumento} {p.numeroDocumento}
                    </option>
                  ))}
                </select>
              </div>
              <div className="campo">
                <label>Tipo de admisión *</label>
                <select value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value, camaId: "" })}>
                  <option value="CONSULTA_EXTERNA">Consulta externa</option>
                  <option value="URGENCIAS">Urgencias</option>
                  <option value="HOSPITALIZACION">Hospitalización</option>
                </select>
              </div>
              {form.tipo === "HOSPITALIZACION" && (
                <div className="campo">
                  <label>Cama * ({camasDisponibles.length} disponibles)</label>
                  <select value={form.camaId} onChange={(e) => setForm({ ...form, camaId: e.target.value })} required>
                    <option value="">Seleccione cama...</option>
                    {camasDisponibles.map((c) => (
                      <option key={c.id} value={c.id}>Habitación {c.habitacion} — Cama {c.numero}</option>
                    ))}
                  </select>
                </div>
              )}
              <div className="campo ancho-completo">
                <label>Motivo de ingreso</label>
                <input value={form.motivoIngreso} onChange={(e) => setForm({ ...form, motivoIngreso: e.target.value })} />
              </div>
            </div>
            <div className="btn-fila">
              <button type="submit" className="btn btn-primario">Crear admisión</button>
            </div>
          </form>
        </div>
      )}

      <div className="tarjeta">
        <h2>🛏️ Censo de camas</h2>
        <div className="censo-grid">
          {camas.map((c) => (
            <div key={c.id} className={`cama-card ${c.estado.toLowerCase()}`}>
              <div className="numero">🛏️ {c.numero}</div>
              <div className="info">
                {c.estado === "OCUPADA" && c.admisionActual?.paciente ? (
                  <>
                    <strong>{nombrePaciente(c.admisionActual.paciente)}</strong>
                    <br />
                    {edad(c.admisionActual.paciente.fechaNacimiento)} años · Adm. #{c.admisionActual.consecutivo}
                  </>
                ) : (
                  c.estado
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="tarjeta">
        <h2>Admisiones activas ({activas.length})</h2>
        {activas.length === 0 ? (
          <p className="vacio">No hay admisiones activas</p>
        ) : (
          <div className="tabla-contenedor">
            <table className="tabla">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Paciente</th>
                  <th>Tipo</th>
                  <th>Ingreso</th>
                  <th>Cama</th>
                  <th>H. clínica</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {activas.map((a) => (
                  <tr key={a.id}>
                    <td>#{a.consecutivo}</td>
                    <td>{nombrePaciente(a.paciente)}</td>
                    <td>
                      <span className={`badge ${a.tipo === "HOSPITALIZACION" ? "badge-rojo" : a.tipo === "URGENCIAS" ? "badge-ambar" : "badge-azul"}`}>
                        {a.tipo.replace("_", " ")}
                      </span>
                    </td>
                    <td>{new Date(a.fechaIngreso).toLocaleString("es-CO", { dateStyle: "short", timeStyle: "short" })}</td>
                    <td>{a.cama ? a.cama.numero : "—"}</td>
                    <td>
                      {a.hcCerrada
                        ? <span className="badge badge-gris">🔒 HC cerrada</span>
                        : <span className="badge badge-verde">HC abierta</span>}
                      {a.motivoIngreso ? <><br /><small style={{ color: "var(--texto-suave)" }}>{a.motivoIngreso}</small></> : null}
                    </td>
                    <td>
                      {puedeAtender && (
                        <button className="btn btn-teal btn-pequeno" onClick={() => navigate(`/atencion/${a.id}`)}>
                          📝 Atención
                        </button>
                      )}{" "}
                      {puedeCerrarHC && !a.hcCerrada && (
                        <button className="btn btn-secundario btn-pequeno" onClick={() => cerrarHC(a.id)}>
                          🔒 Cerrar HC
                        </button>
                      )}{" "}
                      {puedeAdmisionar && (
                        <button className="btn btn-peligro btn-pequeno" onClick={() => egresar(a.id)}>
                          Egresar
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
