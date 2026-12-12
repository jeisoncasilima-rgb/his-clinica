import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { api } from "../api";
import { usePermiso } from "../App";
import type {
  Paciente, Admision, Atencion, NotaProfesional, EscalaAplicada,
  ConsentimientoFirmado, Referencia, Profesional,
} from "../types";
import { nombrePaciente, edad } from "../types";
import SignosVitalesChart from "../components/SignosVitalesChart";

interface AtencionCompleta extends Atencion {
  tensionSistolica?: number;
  tensionDiastolica?: number;
  frecuenciaCardiaca?: number;
  frecuenciaRespiratoria?: number;
  temperatura?: number;
  saturacionO2?: number;
  peso?: number;
  talla?: number;
  antecedentes?: string;
  examenFisico?: string;
  causaExterna?: string;
  incapacidadDias?: number;
  recomendaciones?: string;
  profesional?: Profesional;
}

/** Documento imprimible de la historia clínica completa del paciente */
export default function HistoriaPrint() {
  const { pacienteId } = useParams();
  const navigate = useNavigate();
  const permitido = usePermiso("ADMIN", "MEDICO");

  const [paciente, setPaciente] = useState<Paciente | null>(null);
  const [admisiones, setAdmisiones] = useState<Admision[]>([]);
  const [atenciones, setAtenciones] = useState<AtencionCompleta[]>([]);
  const [notas, setNotas] = useState<NotaProfesional[]>([]);
  const [escalas, setEscalas] = useState<EscalaAplicada[]>([]);
  const [consentimientos, setConsentimientos] = useState<ConsentimientoFirmado[]>([]);
  const [referencias, setReferencias] = useState<Referencia[]>([]);
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    if (!permitido || !pacienteId) return;
    Promise.all([
      api.get<Paciente>(`/api/pacientes/${pacienteId}`),
      api.get<AtencionCompleta[]>(`/api/atenciones?pacienteId=${pacienteId}`),
      api.get<ConsentimientoFirmado[]>(`/api/consentimientos/firmados?pacienteId=${pacienteId}`),
      api.get<Referencia[]>(`/api/referencias?pacienteId=${pacienteId}`),
    ])
      .then(async ([pac, ate, cons, ref]) => {
        setPaciente(pac);
        setAtenciones(ate);
        setConsentimientos(cons);
        setReferencias(ref);
        setAdmisiones(pac.admisiones ?? []);

        // Notas y escalas por admisión
        const idsAdmisiones = (pac.admisiones ?? []).map((a) => a.id);
        const [notasTodas, escalasTodas] = await Promise.all([
          Promise.all(idsAdmisiones.map((id) => api.get<NotaProfesional[]>(`/api/notas?admisionId=${id}`))),
          Promise.all(idsAdmisiones.map((id) => api.get<EscalaAplicada[]>(`/api/escalas/aplicadas?admisionId=${id}`))),
        ]);
        setNotas(notasTodas.flat());
        setEscalas(escalasTodas.flat());
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Error cargando la historia"))
      .finally(() => setCargando(false));
  }, [pacienteId, permitido]);

  async function imprimir() {
    // Toda impresión de HC es un evento auditable
    try {
      await api.post("/api/auditoria/registrar", {
        accion: "IMPRIMIR_HC",
        entidad: "PACIENTE",
        entidadId: pacienteId,
        detalle: `Impresión de historia clínica de ${paciente ? nombrePaciente(paciente) : ""}`,
      });
    } catch { /* no bloquear la impresión por fallo del log */ }
    window.print();
  }

  if (!permitido) return <div className="alerta alerta-error">⛔ Solo médicos y administradores pueden imprimir historias clínicas.</div>;
  if (cargando) return <p className="cargando">Cargando historia clínica...</p>;
  if (error) return <div className="alerta alerta-error">{error}</div>;
  if (!paciente) return null;

  const fechaEmision = new Date().toLocaleString("es-CO", { dateStyle: "long", timeStyle: "short" });
  const firmasPorProfesional = new Map<string, Profesional>();
  atenciones.forEach((a) => { if (a.profesional) firmasPorProfesional.set(a.profesional.id, a.profesional); });

  return (
    <div className="doc-hc">
      {/* Barra de acciones (no se imprime) */}
      <div className="no-print" style={{ display: "flex", gap: "0.6rem", marginBottom: "1rem" }}>
        <button className="btn btn-primario" onClick={imprimir}>🖨️ Imprimir / Guardar PDF</button>
        <button className="btn btn-secundario" onClick={() => navigate("/pacientes")}>← Volver a pacientes</button>
        <small style={{ color: "var(--texto-suave)", alignSelf: "center" }}>
          La impresión queda registrada en la auditoría
        </small>
      </div>

      {/* Encabezado del documento */}
      <header className="doc-encabezado">
        <div>
          <h1>HISTORIA CLÍNICA</h1>
          <p>HIS Clínica — Sistema de Información en Salud</p>
        </div>
        <div className="doc-fecha">Emitida: {fechaEmision}</div>
      </header>

      {/* Datos de identificación (Res. 1995/1999) */}
      <section className="doc-seccion">
        <h2>1. Identificación del paciente</h2>
        <div className="doc-grid">
          <div><strong>Nombre:</strong> {nombrePaciente(paciente)}</div>
          <div><strong>Documento:</strong> {paciente.tipoDocumento} {paciente.numeroDocumento}</div>
          <div><strong>Fecha nacimiento:</strong> {new Date(paciente.fechaNacimiento).toLocaleDateString("es-CO")}</div>
          <div><strong>Edad:</strong> {edad(paciente.fechaNacimiento)} años</div>
          <div><strong>Sexo:</strong> {paciente.sexo}</div>
          <div><strong>Régimen:</strong> {paciente.regimen}</div>
          <div><strong>EPS:</strong> {paciente.eps || "—"}</div>
          <div><strong>Teléfonos:</strong> {[paciente.telefono, paciente.telefono2].filter(Boolean).join(" / ") || "—"}</div>
          <div><strong>Dirección:</strong> {paciente.direccion || "—"} {paciente.ciudad ? `· ${paciente.ciudad}` : ""}</div>
          <div><strong>Ocupación:</strong> {paciente.ocupacion || "—"}</div>
          <div><strong>Etnia:</strong> {paciente.etnia || "—"}</div>
          <div><strong>Grupo sanguíneo:</strong> {paciente.grupoSanguineo || "—"}</div>
          <div><strong>Alergias:</strong> {paciente.alergias || "Ninguna conocida"}</div>
          <div><strong>Acudiente:</strong> {paciente.acudienteNombre ? `${paciente.acudienteNombre} (${paciente.acudienteParentesco || "—"}) · ${paciente.acudienteTelefono || ""}` : "—"}</div>
        </div>
      </section>

      {/* Admisiones */}
      <section className="doc-seccion">
        <h2>2. Admisiones ({admisiones.length})</h2>
        {admisiones.length === 0 ? <p className="doc-vacio">Sin admisiones registradas.</p> : (
          <table className="doc-tabla">
            <thead><tr><th>#</th><th>Tipo</th><th>Ingreso</th><th>Egreso</th><th>Estado</th><th>HC</th></tr></thead>
            <tbody>
              {admisiones.map((a) => (
                <tr key={a.id}>
                  <td>{a.consecutivo}</td>
                  <td>{a.tipo.replace("_", " ")}</td>
                  <td>{new Date(a.fechaIngreso).toLocaleString("es-CO", { dateStyle: "short", timeStyle: "short" })}</td>
                  <td>{a.fechaEgreso ? new Date(a.fechaEgreso).toLocaleString("es-CO", { dateStyle: "short", timeStyle: "short" }) : "—"}</td>
                  <td>{a.estado}</td>
                  <td>{a.hcCerrada ? "Cerrada" : "Abierta"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {/* Evoluciones médicas */}
      <section className="doc-seccion">
        <h2>3. Evoluciones médicas ({atenciones.length})</h2>
        {atenciones.length === 0 ? <p className="doc-vacio">Sin evoluciones registradas.</p> : atenciones.map((a, i) => (
          <div key={a.id} className="doc-nota">
            <div className="doc-nota-enc">
              <strong>Evolución #{i + 1}</strong> · {new Date(a.fecha).toLocaleString("es-CO", { dateStyle: "short", timeStyle: "short" })}
              {a.profesional ? ` · ${a.profesional.nombres} ${a.profesional.apellidos}${a.profesional.registroMedico ? ` (R.M. ${a.profesional.registroMedico})` : ""}` : ""}
            </div>
            <p><strong>Motivo de consulta:</strong> {a.motivoConsulta}</p>
            <p><strong>Enfermedad actual:</strong> {a.enfermedadActual}</p>
            {a.antecedentes && <p><strong>Antecedentes:</strong> {a.antecedentes}</p>}
            <p><strong>Signos vitales:</strong>
              {a.tensionSistolica ? ` TA ${a.tensionSistolica}/${a.tensionDiastolica ?? "?"} mmHg,` : ""}
              {a.frecuenciaCardiaca ? ` FC ${a.frecuenciaCardiaca} lpm,` : ""}
              {a.frecuenciaRespiratoria ? ` FR ${a.frecuenciaRespiratoria} rpm,` : ""}
              {a.temperatura ? ` T ${a.temperatura}°C,` : ""}
              {a.saturacionO2 ? ` SpO₂ ${a.saturacionO2}%,` : ""}
              {a.peso ? ` Peso ${a.peso} kg,` : ""}
              {" —"}
            </p>
            {a.examenFisico && <p><strong>Examen físico:</strong> {a.examenFisico}</p>}
            <p><strong>Diagnósticos:</strong> {a.diagnosticoPrincipal}{a.diagnosticoRel1 ? `, ${a.diagnosticoRel1}` : ""}{a.diagnosticoRel2 ? `, ${a.diagnosticoRel2}` : ""}</p>
            {a.planManejo && <p><strong>Plan de manejo:</strong> {a.planManejo}</p>}
            {a.incapacidadDias ? <p><strong>Incapacidad:</strong> {a.incapacidadDias} días</p> : null}
            {a.recomendaciones && <p><strong>Recomendaciones:</strong> {a.recomendaciones}</p>}
            {/* Sello y firma del profesional */}
            {a.profesional && (
              <div className="doc-firma">
                <div>
                  {a.profesional.firmaBase64 && <img src={a.profesional.firmaBase64} alt="Firma" className="doc-firma-img" />}
                  <div className="doc-firma-linea" />
                  <div>{a.profesional.nombres} {a.profesional.apellidos}</div>
                  <div className="doc-firma-rm">R.M. {a.profesional.registroMedico || "—"} · {a.profesional.especialidad || "Médico"}</div>
                </div>
              </div>
            )}
          </div>
        ))}
      </section>

      {/* Escalas */}
      <section className="doc-seccion">
        <h2>4. Escalas clínicas aplicadas ({escalas.length})</h2>
        {escalas.length === 0 ? <p className="doc-vacio">Sin escalas aplicadas.</p> : (
          <table className="doc-tabla">
            <thead><tr><th>Fecha</th><th>Escala</th><th>Puntaje</th><th>Interpretación</th><th>Aplicada por</th></tr></thead>
            <tbody>
              {escalas.map((e) => (
                <tr key={e.id}>
                  <td>{new Date(e.fecha).toLocaleString("es-CO", { dateStyle: "short", timeStyle: "short" })}</td>
                  <td>{e.escala?.nombre ?? e.codigoEscala}</td>
                  <td>{e.puntaje}</td>
                  <td>{e.interpretacion}</td>
                  <td>{e.aplicadaPor}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {/* Notas de profesionales */}
      <section className="doc-seccion">
        <h2>5. Notas de otros profesionales ({notas.length})</h2>
        {notas.length === 0 ? <p className="doc-vacio">Sin notas registradas.</p> : notas.map((n) => (
          <div key={n.id} className="doc-nota">
            <div className="doc-nota-enc">
              <strong>{n.tipo.replace("_", " ")}</strong> · {new Date(n.fecha).toLocaleString("es-CO", { dateStyle: "short", timeStyle: "short" })} · {n.autorNombre}
            </div>
            <p style={{ whiteSpace: "pre-wrap" }}>{n.contenido}</p>
          </div>
        ))}
      </section>

      {/* Consentimientos */}
      <section className="doc-seccion">
        <h2>6. Consentimientos informados ({consentimientos.length})</h2>
        {consentimientos.length === 0 ? <p className="doc-vacio">Sin consentimientos registrados.</p> : (
          <table className="doc-tabla">
            <thead><tr><th>Fecha</th><th>Consentimiento</th><th>Decisión</th><th>Testigo</th><th>Firma</th></tr></thead>
            <tbody>
              {consentimientos.map((c) => (
                <tr key={c.id}>
                  <td>{new Date(c.fecha).toLocaleString("es-CO", { dateStyle: "short", timeStyle: "short" })}</td>
                  <td>{c.plantilla?.nombre}</td>
                  <td>{c.acepta ? "Aceptó" : "No aceptó"}</td>
                  <td>{c.testigoNombre || "—"}</td>
                  <td>{c.firmaBase64 ? <img src={c.firmaBase64} alt="Firma" className="doc-firma-img" /> : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {/* Referencias */}
      <section className="doc-seccion">
        <h2>7. Referencias y contrarreferencias ({referencias.length})</h2>
        {referencias.length === 0 ? <p className="doc-vacio">Sin documentos de referencia.</p> : referencias.map((r) => (
          <div key={r.id} className="doc-nota">
            <div className="doc-nota-enc">
              <strong>{r.tipo === "REFERENCIA" ? "➡️ REFERENCIA a" : "⬅️ CONTRARREFERENCIA de"} {r.institucion}</strong> · {new Date(r.fecha).toLocaleString("es-CO", { dateStyle: "short" })} · {r.profesionalNombre}
            </div>
            <p><strong>Servicio:</strong> {r.servicio || "—"}</p>
            <p><strong>Motivo:</strong> {r.motivo}</p>
            <p><strong>Resumen clínico:</strong> {r.resumenClinico}</p>
            <p><strong>Diagnóstico:</strong> {r.diagnostico}</p>
            {r.recomendaciones && <p><strong>Recomendaciones:</strong> {r.recomendaciones}</p>}
          </div>
        ))}
      </section>

      <footer className="doc-pie">
        Documento generado por HIS Clínica · Impreso por acceso autenticado · Uso confidencial conforme a la Res. 1995 de 1999 y la Ley 1581 de 2012
      </footer>
    </div>
  );
}
