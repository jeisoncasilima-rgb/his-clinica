import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api";
import { useSesion, usePermiso } from "../App";
import type { Cita, Paciente, Profesional, Admision } from "../types";
import { nombrePaciente } from "../types";

const ESTADO_BADGE: Record<string, string> = {
  PROGRAMADA: "badge-azul",
  CONFIRMADA: "badge-verde",
  ATENDIDA: "badge-gris",
  CANCELADA: "badge-rojo",
  NO_ASISTIO: "badge-ambar",
};

export default function Agenda() {
  const navigate = useNavigate();
  const { usuario } = useSesion();
  const esMedico = usePermiso("MEDICO") && !usePermiso("ADMIN");
  const puedeAgendar = usePermiso("ADMIN", "ADMISIONISTA");
  const hoy = new Date().toISOString().slice(0, 10);
  const [fecha, setFecha] = useState(hoy);
  const [citas, setCitas] = useState<Cita[]>([]);
  const [pacientes, setPacientes] = useState<Paciente[]>([]);
  const [profesionales, setProfesionales] = useState<Profesional[]>([]);
  const [mostrarForm, setMostrarForm] = useState(false);
  const [form, setForm] = useState({ pacienteId: "", profesionalId: "", fecha: hoy, hora: "08:00", motivo: "" });
  const [error, setError] = useState("");
  const [exito, setExito] = useState("");

  async function cargar() {
    try {
      setCitas(await api.get<Cita[]>(`/api/citas?fecha=${fecha}`));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error cargando agenda");
    }
  }

  useEffect(() => {
    cargar();
  }, [fecha]);

  useEffect(() => {
    api.get<Paciente[]>("/api/pacientes").then(setPacientes).catch(() => {});
    api.get<Profesional[]>("/api/profesionales").then(setProfesionales).catch(() => {});
  }, []);

  async function crearCita(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setExito("");
    try {
      await api.post("/api/citas", {
        pacienteId: form.pacienteId,
        profesionalId: form.profesionalId,
        fechaHora: new Date(`${form.fecha}T${form.hora}:00`).toISOString(),
        motivo: form.motivo || undefined,
      });
      setExito("Cita programada correctamente");
      setMostrarForm(false);
      setForm({ ...form, motivo: "" });
      cargar();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error creando cita");
    }
  }

  async function cambiarEstado(id: string, estado: string) {
    try {
      await api.patch(`/api/citas/${id}/estado`, { estado });
      cargar();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error actualizando");
    }
  }

  // El médico inicia la atención desde la cita: crea la admisión de consulta
  // externa, marca la cita como ATENDIDA y abre el formulario de historia clínica
  async function iniciarAtencion(cita: Cita) {
    setError("");
    try {
      const admision = await api.post<Admision>("/api/admisiones", {
        pacienteId: cita.pacienteId,
        tipo: "CONSULTA_EXTERNA",
        viaIngreso: "Cita programada",
        motivoIngreso: cita.motivo || "Consulta externa",
      });
      await api.patch(`/api/citas/${cita.id}/estado`, { estado: "ATENDIDA" });
      navigate(`/atencion/${admision.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error iniciando la atención");
    }
  }

  return (
    <div>
      <h1>{esMedico ? "Mi agenda" : "Agenda médica"}</h1>
      <p className="descripcion">
        {esMedico
          ? "Tus citas programadas — desde aquí inicias la atención y la historia clínica"
          : "Programación y gestión de citas de consulta externa"}
      </p>

      {error && <div className="alerta alerta-error">{error}</div>}
      {exito && <div className="alerta alerta-exito">{exito}</div>}

      <div className="barra-acciones">
        <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />
        {puedeAgendar && (
          <button className="btn btn-primario" onClick={() => setMostrarForm(!mostrarForm)}>
            {mostrarForm ? "✕ Cancelar" : "+ Nueva cita"}
          </button>
        )}
      </div>

      {mostrarForm && puedeAgendar && (
        <div className="tarjeta">
          <h2>Programar cita</h2>
          <form onSubmit={crearCita}>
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
                <label>Profesional *</label>
                <select value={form.profesionalId} onChange={(e) => setForm({ ...form, profesionalId: e.target.value })} required>
                  <option value="">Seleccione...</option>
                  {profesionales.map((pr) => (
                    <option key={pr.id} value={pr.id}>
                      {pr.nombres} {pr.apellidos} — {pr.especialidad || "General"}
                    </option>
                  ))}
                </select>
              </div>
              <div className="campo">
                <label>Fecha *</label>
                <input type="date" value={form.fecha} onChange={(e) => setForm({ ...form, fecha: e.target.value })} required />
              </div>
              <div className="campo">
                <label>Hora *</label>
                <input type="time" value={form.hora} onChange={(e) => setForm({ ...form, hora: e.target.value })} required />
              </div>
              <div className="campo ancho-completo">
                <label>Motivo de consulta</label>
                <input value={form.motivo} onChange={(e) => setForm({ ...form, motivo: e.target.value })} placeholder="Ej: Control de hipertensión" />
              </div>
            </div>
            <div className="btn-fila">
              <button type="submit" className="btn btn-primario">Programar</button>
            </div>
          </form>
        </div>
      )}

      <div className="tarjeta">
        <h2>Citas del {new Date(fecha + "T12:00:00").toLocaleDateString("es-CO", { weekday: "long", day: "numeric", month: "long" })}</h2>
        {citas.length === 0 ? (
          <p className="vacio">
            {esMedico
              ? `No tienes citas programadas para esta fecha${usuario?.profesionalId ? "" : " — ⚠️ tu usuario no está vinculado a un profesional"}`
              : "No hay citas para esta fecha"}
          </p>
        ) : (
          <div className="tabla-contenedor">
            <table className="tabla">
              <thead>
                <tr>
                  <th>Hora</th>
                  <th>Paciente</th>
                  <th>Documento</th>
                  <th>Profesional</th>
                  <th>Motivo</th>
                  <th>Estado</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {citas.map((c) => (
                  <tr key={c.id}>
                    <td><strong>{new Date(c.fechaHora).toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit" })}</strong></td>
                    <td>{nombrePaciente(c.paciente)}</td>
                    <td>{c.paciente?.tipoDocumento} {c.paciente?.numeroDocumento}</td>
                    <td>{c.profesional ? `${c.profesional.nombres} ${c.profesional.apellidos}` : "—"}</td>
                    <td>{c.motivo || "—"}</td>
                    <td><span className={`badge ${ESTADO_BADGE[c.estado]}`}>{c.estado}</span></td>
                    <td>
                      {/* Médico: botón para iniciar la atención clínica desde la cita */}
                      {esMedico && (c.estado === "CONFIRMADA" || c.estado === "PROGRAMADA") && (
                        <button className="btn btn-primario btn-pequeno" onClick={() => iniciarAtencion(c)}>
                          🩺 Atender
                        </button>
                      )}
                      {esMedico && c.estado === "ATENDIDA" && (
                        <span className="badge badge-verde">✓ Historia creada</span>
                      )}
                      {/* Recepción/admin: gestión de la cita */}
                      {puedeAgendar && c.estado === "PROGRAMADA" && (
                        <button className="btn btn-teal btn-pequeno" onClick={() => cambiarEstado(c.id, "CONFIRMADA")}>Confirmar</button>
                      )}{" "}
                      {puedeAgendar && (c.estado === "PROGRAMADA" || c.estado === "CONFIRMADA") && (
                        <>
                          <button className="btn btn-secundario btn-pequeno" onClick={() => cambiarEstado(c.id, "NO_ASISTIO")}>No asistió</button>{" "}
                          <button className="btn btn-peligro btn-pequeno" onClick={() => cambiarEstado(c.id, "CANCELADA")}>Cancelar</button>
                        </>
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
