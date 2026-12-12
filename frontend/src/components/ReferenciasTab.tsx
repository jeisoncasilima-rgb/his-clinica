import { useEffect, useState } from "react";
import { api } from "../api";
import { usePermiso } from "../App";
import type { Referencia, Paciente } from "../types";
import { nombrePaciente } from "../types";

interface Props {
  paciente: Paciente;
  admisionId?: string;
}

/** Pestaña de referencia / contrarreferencia del paciente */
export default function ReferenciasTab({ paciente, admisionId }: Props) {
  const puedeCrear = usePermiso("ADMIN", "MEDICO");
  const [referencias, setReferencias] = useState<Referencia[]>([]);
  const [tipo, setTipo] = useState<"REFERENCIA" | "CONTRAREFERENCIA">("REFERENCIA");
  const [institucion, setInstitucion] = useState("");
  const [servicio, setServicio] = useState("");
  const [motivo, setMotivo] = useState("");
  const [resumenClinico, setResumenClinico] = useState("");
  const [diagnostico, setDiagnostico] = useState("");
  const [recomendaciones, setRecomendaciones] = useState("");
  const [error, setError] = useState("");
  const [exito, setExito] = useState("");

  async function cargar() {
    try {
      setReferencias(await api.get<Referencia[]>(`/api/referencias?pacienteId=${paciente.id}`));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error cargando referencias");
    }
  }

  useEffect(() => {
    cargar();
  }, [paciente.id]);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setExito("");
    try {
      await api.post("/api/referencias", {
        pacienteId: paciente.id,
        admisionId: admisionId || undefined,
        tipo,
        institucion,
        servicio: servicio || undefined,
        motivo,
        resumenClinico,
        diagnostico,
        recomendaciones: recomendaciones || undefined,
      });
      setExito(
        tipo === "REFERENCIA"
          ? `Referencia a ${institucion} registrada`
          : `Contrarreferencia de ${institucion} registrada`
      );
      setInstitucion(""); setServicio(""); setMotivo(""); setResumenClinico(""); setDiagnostico(""); setRecomendaciones("");
      cargar();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error guardando la referencia");
    }
  }

  return (
    <div>
      {error && <div className="alerta alerta-error">{error}</div>}
      {exito && <div className="alerta alerta-exito">{exito}</div>}

      {puedeCrear && (
        <div className="tarjeta">
          <h2>🔀 Nuevo documento de continuidad</h2>
          <form onSubmit={guardar}>
            <div className="form-grid">
              <div className="campo">
                <label>Tipo de documento</label>
                <select value={tipo} onChange={(e) => setTipo(e.target.value as never)}>
                  <option value="REFERENCIA">Referencia (enviar a otra IPS)</option>
                  <option value="CONTRAREFERENCIA">Contrarreferencia (informe de retorno)</option>
                </select>
              </div>
              <div className="campo">
                <label>Institución *</label>
                <input
                  value={institucion}
                  onChange={(e) => setInstitucion(e.target.value)}
                  required
                  placeholder={tipo === "REFERENCIA" ? "Ej: Hospital Departamental" : "Ej: IPS Remitente"}
                />
              </div>
              <div className="campo">
                <label>Servicio / especialidad</label>
                <input value={servicio} onChange={(e) => setServicio(e.target.value)} placeholder="Ej: Psiquiatría" />
              </div>
              <div className="campo">
                <label>Diagnóstico principal (CIE-10) *</label>
                <input value={diagnostico} onChange={(e) => setDiagnostico(e.target.value)} required placeholder="Ej: F329" />
              </div>
              <div className="campo ancho-completo">
                <label>Motivo *</label>
                <textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} required rows={2} />
              </div>
              <div className="campo ancho-completo">
                <label>Resumen clínico *</label>
                <textarea value={resumenClinico} onChange={(e) => setResumenClinico(e.target.value)} required rows={4} placeholder="Hallazgos relevantes, tratamientos realizados, evolución..." />
              </div>
              <div className="campo ancho-completo">
                <label>Recomendaciones</label>
                <textarea value={recomendaciones} onChange={(e) => setRecomendaciones(e.target.value)} rows={2} />
              </div>
            </div>
            <div className="btn-fila">
              <button type="submit" className="btn btn-primario">Guardar documento</button>
            </div>
          </form>
        </div>
      )}

      <div className="tarjeta">
        <h2>Documentos de {nombrePaciente(paciente)} ({referencias.length})</h2>
        {referencias.length === 0 ? (
          <p className="vacio">Sin referencias ni contrarreferencias</p>
        ) : (
          referencias.map((r) => (
            <div key={r.id} style={{ border: "1px solid var(--borde)", borderRadius: "8px", padding: "0.9rem", marginBottom: "0.8rem", background: "#fff" }}>
              <div style={{ marginBottom: "0.4rem" }}>
                <span className={`badge ${r.tipo === "REFERENCIA" ? "badge-ambar" : "badge-verde"}`}>{r.tipo}</span>{" "}
                <strong>{r.tipo === "REFERENCIA" ? "a" : "de"} {r.institucion}</strong>
                <small style={{ color: "var(--texto-suave)" }}> · {new Date(r.fecha).toLocaleString("es-CO", { dateStyle: "short", timeStyle: "short" })} · {r.profesionalNombre}</small>
              </div>
              <p style={{ fontSize: "0.88rem" }}><strong>Servicio:</strong> {r.servicio || "—"} · <strong>Dx:</strong> {r.diagnostico}</p>
              <p style={{ fontSize: "0.88rem", whiteSpace: "pre-wrap" }}>{r.resumenClinico}</p>
              {r.recomendaciones && <p style={{ fontSize: "0.88rem" }}><strong>Recomendaciones:</strong> {r.recomendaciones}</p>}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
