import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api";
import { usePermiso, useSesion } from "../App";
import type { Turno, Paciente, Admision } from "../types";
import { nombrePaciente } from "../types";

const TIPOS = [
  { valor: "SACAR_CITA", etiqueta: "Solicitar cita", prefijo: "SC", destino: "Recepción" },
  { valor: "CITA_MEDICA", etiqueta: "Consulta médica", prefijo: "CM", destino: "El profesional lo llama" },
  { valor: "FACTURACION", etiqueta: "Pagos / Facturación", prefijo: "FA", destino: "Ventanilla de facturación" },
];

const ESTADO_BADGE: Record<string, string> = {
  EN_ESERA: "badge-azul",
  LLAMADO: "badge-ambar",
  ATENDIDO: "badge-verde",
  CANCELADO: "badge-gris",
};

export default function Turnos() {
  const navigate = useNavigate();
  const { usuario } = useSesion();
  const puedeCrear = usePermiso("ADMIN", "ADMISIONISTA");
  const puedeLlamar = usePermiso("ADMIN", "ADMISIONISTA", "MEDICO", "ENFERMERO");
  const esMedico = usuario?.rol === "MEDICO";

  const [turnos, setTurnos] = useState<Turno[]>([]);
  const [pacientes, setPacientes] = useState<Paciente[]>([]);
  const [busqueda, setBusqueda] = useState("");
  const [pacienteId, setPacienteId] = useState("");
  const [nombreInvitado, setNombreInvitado] = useState("");
  const [prioridad, setPrioridad] = useState(false);
  const [servicio, setServicio] = useState("");
  const [error, setError] = useState("");
  const [exito, setExito] = useState("");

  async function cargar() {
    try {
      const url = esMedico ? "/api/turnos?mine=1&estado=EN_ESERA" : "/api/turnos";
      setTurnos(await api.get<Turno[]>(url));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error cargando turnos");
    }
  }

  useEffect(() => {
    cargar();
    const t = setInterval(cargar, 5000); // fila en vivo
    return () => clearInterval(t);
  }, [usuario?.rol]);

  useEffect(() => {
    api.get<Paciente[]>("/api/pacientes").then(setPacientes).catch(() => {});
  }, []);

  const resultadosBusqueda = pacientes.filter(
    (p) =>
      !busqueda.trim() ||
      p.numeroDocumento.includes(busqueda) ||
      nombrePaciente(p).toLowerCase().includes(busqueda.toLowerCase())
  ).slice(0, 8);

  async function crearTurno(tipo: string) {
    setError("");
    setExito("");
    try {
      const r = await api.post<{ mensaje?: string; codigo?: string }>("/api/turnos", {
        tipo,
        prioridad,
        pacienteId: pacienteId || undefined,
        nombreInvitado: !pacienteId ? nombreInvitado || undefined : undefined,
        servicio: servicio || undefined,
      });
      const etiqueta = TIPOS.find((t) => t.valor === tipo)?.etiqueta;
      if (!r.codigo) throw new Error("La respuesta del servidor no incluyó el turno");
      setExito(`Turno ${r.codigo} asignado (${etiqueta})`);
      setNombreInvitado("");
      setServicio("");
      setPacienteId("");
      setBusqueda("");
      cargar();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error creando el turno");
    }
  }

  /** Anuncia el llamado con la voz del navegador (sirve sin TV: suena en este computador) */
  function anunciarEnEsteEquipo(codigo: string, nombre: string, consultorio: string) {
    if (!("speechSynthesis" in window)) return;
    const letras = codigo.replace("-", " ").split("").join(" ").replace(/(\d)\s(\d)/g, "$1$2");
    const voz = new SpeechSynthesisUtterance(`Atención. Turno ${letras}. ${nombre}. ${consultorio}.`);
    voz.lang = "es-CO";
    voz.rate = 0.9;
    window.speechSynthesis.cancel(); // cancela anuncios previos
    window.speechSynthesis.speak(voz);
  }

  // Último llamado para mostrarlo en pantalla (y anunciarlo por voz)
  const [ultimoLlamado, setUltimoLlamado] = useState<{ codigo: string; nombre: string; consultorio: string } | null>(null);

  // El médico inicia la atención clínica desde el turno: crea la admisión y abre la HC
  async function atenderClinico(t: Turno) {
    setError("");
    try {
      const admision = await api.post<Admision>(`/api/turnos/${t.id}/crear-admision`, {});
      setExito(`Turno ${t.codigo} → admisión #${admision.consecutivo} creada`);
      navigate(`/atencion/${admision.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error creando la admisión desde el turno");
    }
  }

  async function accion(turno: Turno, accion: "llamar" | "atender" | "cancelar") {
    setError("");
    try {
      if (accion === "llamar") {
        const consultorio = esMedico ? "Consultorio 1" : "Recepción";
        const r = await api.post<Turno>(`/api/turnos/${turno.id}/llamar`, { consultorio });
        const nombre = r.paciente
          ? `${r.paciente.primerNombre} ${r.paciente.primerApellido}`
          : r.nombreInvitado ?? "";
        setUltimoLlamado({ codigo: r.codigo, nombre, consultorio });
        // Suena en este computador (y también en el TV si la pantalla está abierta)
        anunciarEnEsteEquipo(r.codigo, nombre, consultorio);
      }
      if (accion === "atender") await api.post(`/api/turnos/${turno.id}/atender`, {});
      if (accion === "cancelar") await api.post(`/api/turnos/${turno.id}/cancelar`, {});
      cargar();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error en la acción");
    }
  }

  return (
    <div>
      <h1>Turnos de atención</h1>
      <p className="descripcion">
        Asigne el turno según el motivo de visita — el paciente es llamado por la pantalla de la sala
        {" "}<a href="/pantalla" target="_blank" rel="noreferrer"><button className="btn btn-secundario btn-pequeno">📺 Abrir pantalla de sala</button></a>
      </p>

      {error && <div className="alerta alerta-error">{error}</div>}
      {exito && <div className="alerta alerta-exito">{exito}</div>}

      {ultimoLlamado && (
        <div className="alerta alerta-info" style={{ display: "flex", alignItems: "center", gap: "1rem", flexWrap: "wrap" }}>
          <span style={{ fontSize: "1.3rem", fontWeight: 800 }}>🔔 {ultimoLlamado.codigo} — {ultimoLlamado.nombre} → {ultimoLlamado.consultorio}</span>
          <small style={{ fontSize: "0.8rem" }}>
            El anuncio sonó en este computador y se muestra en la 📺 pantalla de la sala (abierta en el TV).
          </small>
        </div>
      )}

      {puedeCrear && (
        <div className="tarjeta">
          <h2>🎟️ Asignar turno</h2>
          <div className="form-grid" style={{ marginBottom: "1rem" }}>
            <div className="campo">
              <label>Paciente registrado (opcional)</label>
              <input
                type="search"
                placeholder="Buscar por documento o nombre..."
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
              />
              {busqueda && resultadosBusqueda.length > 0 && (
                <div style={{ border: "1px solid var(--borde)", borderRadius: "8px", maxHeight: "160px", overflowY: "auto" }}>
                  {resultadosBusqueda.map((p) => (
                    <div
                      key={p.id}
                      style={{ padding: "0.4rem 0.6rem", cursor: "pointer", fontSize: "0.88rem" }}
                      onClick={() => { setPacienteId(p.id); setBusqueda(nombrePaciente(p)); }}
                    >
                      {nombrePaciente(p)} — {p.tipoDocumento} {p.numeroDocumento}
                    </div>
                  ))}
                </div>
              )}
              {pacienteId && (
                <small style={{ color: "var(--exito)" }}>✓ Paciente seleccionado</small>
              )}
            </div>
            <div className="campo">
              <label>O nombre de la persona (sin registro)</label>
              <input
                value={pacienteId ? "" : nombreInvitado}
                disabled={!!pacienteId}
                onChange={(e) => setNombreInvitado(e.target.value)}
                placeholder="Ej: Visitante de otra EPS"
              />
            </div>
            <div className="campo">
              <label>Servicio solicitado (opcional)</label>
              <input value={servicio} onChange={(e) => setServicio(e.target.value)} placeholder="Ej: Psicología, medicina general..." />
            </div>
            <div className="campo">
              <label>Prioridad (discapacidad, adulto mayor, embarazo)</label>
              <select value={prioridad ? "si" : "no"} onChange={(e) => setPrioridad(e.target.value === "si")}>
                <option value="no">Normal</option>
                <option value="si">⚡ Prioritaria (pasa primero)</option>
              </select>
            </div>
          </div>
          <div className="btn-fila">
            {TIPOS.map((t) => (
              <button
                key={t.valor}
                className="btn btn-primario"
                disabled={!pacienteId && !nombreInvitado.trim()}
                onClick={() => crearTurno(t.valor)}
                title={t.destino}
              >
                🎟️ {t.etiqueta}
              </button>
            ))}
          </div>
          <p style={{ fontSize: "0.8rem", color: "var(--texto-suave)", marginTop: "0.6rem" }}>
            "Solicitar cita" entra a la fila de recepción · "Consulta médica" le aparece al médico para llamarlo ·
            "Pagos" entra a la fila de facturación.
          </p>
        </div>
      )}

      <div className="tarjeta">
        <h2>{esMedico ? "🎟️ Turnos de consulta que te corresponden" : "Fila de espera en vivo"} ({turnos.length})</h2>
        {turnos.length === 0 ? (
          <p className="vacio">
            {esMedico ? "No hay pacientes esperando consulta" : "No hay turnos en espera"}
          </p>
        ) : (
          <div className="tabla-contenedor">
            <table className="tabla">
              <thead>
                <tr>
                  <th>Turno</th><th>Tipo</th><th>Nombre</th><th>Servicio</th><th>Estado</th><th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {turnos.map((t) => {
                  const etiquetaTipo = TIPOS.find((x) => x.valor === t.tipo)?.etiqueta ?? t.tipo;
                  return (
                    <tr key={t.id}>
                      <td><strong style={{ fontSize: "1rem" }}>{t.prioridad ? "⚡ " : ""}{t.codigo}</strong></td>
                      <td>{etiquetaTipo}</td>
                      <td>
                        {t.paciente ? `${t.paciente.primerNombre} ${t.paciente.primerApellido}` : t.nombreInvitado}
                        {t.paciente && <small style={{ color: "var(--texto-suave)" }}> · {t.paciente.numeroDocumento}</small>}
                      </td>
                      <td>{t.servicio || "—"}</td>
                      <td><span className={`badge ${ESTADO_BADGE[t.estado]}`}>{t.estado}</span></td>
                      <td>
                        {t.estado === "EN_ESERA" && puedeLlamar && (
                          <button className="btn btn-teal btn-pequeno" onClick={() => accion(t, "llamar")}>
                            🔔 Llamar
                          </button>
                        )}{" "}
                        {t.estado === "LLAMADO" && puedeLlamar && (
                          <button className="btn btn-secundario btn-pequeno" onClick={() => accion(t, "atender")}>
                            ✓ Atendido
                          </button>
                        )}{" "}
                        {t.estado === "LLAMADO" && esMedico && t.pacienteId && (
                          <button className="btn btn-primario btn-pequeno" onClick={() => atenderClinico(t)}>
                            📝 Atender
                          </button>
                        )}{" "}
                        {t.estado === "EN_ESERA" && puedeCrear && (
                          <button className="btn btn-peligro btn-pequeno" onClick={() => accion(t, "cancelar")}>
                            Cancelar
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
