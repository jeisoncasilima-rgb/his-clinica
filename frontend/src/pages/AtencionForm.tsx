import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { api } from "../api";
import { usePermiso } from "../App";
import type { Admision, Cie10 } from "../types";
import { nombrePaciente, edad } from "../types";
import EscalasTab from "../components/EscalasTab";
import ConsentimientosTab from "../components/ConsentimientosTab";
import NotasTab from "../components/NotasTab";
import ReferenciasTab from "../components/ReferenciasTab";
import SignosVitalesChart, { type MuestraSignos } from "../components/SignosVitalesChart";

type Pestaña = "evolucion" | "escalas" | "notas" | "consentimientos" | "signos" | "referencias";

interface FormulaForm {
  medicamento: string;
  esPos: boolean;
  dosis: string;
  frecuencia: string;
  duracionDias: number;
  cantidad: number;
}

const FORMULA_VACIA: FormulaForm = { medicamento: "", esPos: true, dosis: "", frecuencia: "", duracionDias: 1, cantidad: 1 };

export default function AtencionForm() {
  const { admisionId } = useParams();
  const navigate = useNavigate();
  const puedeEscribir = usePermiso("ADMIN", "MEDICO");
  const puedeCerrar = usePermiso("ADMIN", "MEDICO");

  const [pestaña, setPestaña] = useState<Pestaña>("evolucion");
  const [admision, setAdmision] = useState<(Admision & { atenciones?: { id: string; fecha: string; motivoConsulta: string; diagnosticoPrincipal: string }[] }) | null>(null);
  const [error, setError] = useState("");
  const [exito, setExito] = useState("");

  // Búsqueda CIE-10
  const [busquedaCie, setBusquedaCie] = useState("");
  const [resultadosCie, setResultadosCie] = useState<Cie10[]>([]);

  const [form, setForm] = useState({
    motivoConsulta: "",
    enfermedadActual: "",
    antecedentes: "",
    tensionSistolica: "",
    tensionDiastolica: "",
    frecuenciaCardiaca: "",
    frecuenciaRespiratoria: "",
    temperatura: "",
    saturacionO2: "",
    peso: "",
    talla: "",
    examenFisico: "",
    diagnosticoPrincipal: "",
    diagnosticoRel1: "",
    diagnosticoRel2: "",
    planManejo: "",
    incapacidadDias: "",
    recomendaciones: "",
  });
  const [formulas, setFormulas] = useState<FormulaForm[]>([]);

  const [signos, setSignos] = useState<MuestraSignos[]>([]);

  useEffect(() => {
    api.get<typeof admision>(`/api/admisiones/${admisionId}`)
      .then(setAdmision)
      .catch((e) => setError(e.message));
  }, [admisionId, exito]);

  // Cargar signos vitales al abrir la pestaña de gráficas
  useEffect(() => {
    if (pestaña === "signos") {
      api.get<MuestraSignos[]>(`/api/atenciones/signos-vitales?admisionId=${admisionId}`)
        .then(setSignos)
        .catch(() => setSignos([]));
    }
  }, [pestaña, admisionId]);

  useEffect(() => {
    if (busquedaCie.length < 2) {
      setResultadosCie([]);
      return;
    }
    const t = setTimeout(() => {
      api.get<Cie10[]>(`/api/catalogos/cie10?q=${encodeURIComponent(busquedaCie)}`)
        .then(setResultadosCie)
        .catch(() => {});
    }, 300);
    return () => clearTimeout(t);
  }, [busquedaCie]);

  const num = (v: string) => (v === "" ? undefined : Number(v));

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setExito("");
    try {
      await api.post("/api/atenciones", {
        admisionId,
        motivoConsulta: form.motivoConsulta,
        enfermedadActual: form.enfermedadActual,
        antecedentes: form.antecedentes || undefined,
        tensionSistolica: num(form.tensionSistolica),
        tensionDiastolica: num(form.tensionDiastolica),
        frecuenciaCardiaca: num(form.frecuenciaCardiaca),
        frecuenciaRespiratoria: num(form.frecuenciaRespiratoria),
        temperatura: num(form.temperatura),
        saturacionO2: num(form.saturacionO2),
        peso: num(form.peso),
        talla: num(form.talla),
        examenFisico: form.examenFisico || undefined,
        diagnosticoPrincipal: form.diagnosticoPrincipal,
        diagnosticoRel1: form.diagnosticoRel1 || undefined,
        diagnosticoRel2: form.diagnosticoRel2 || undefined,
        planManejo: form.planManejo || undefined,
        incapacidadDias: num(form.incapacidadDias),
        recomendaciones: form.recomendaciones || undefined,
        formulas: formulas.filter((f) => f.medicamento.trim() !== ""),
      });
      setExito("Atención registrada en la historia clínica");
      setForm({ ...form, motivoConsulta: "", enfermedadActual: "", examenFisico: "", planManejo: "", recomendaciones: "", incapacidadDias: "", diagnosticoPrincipal: "", diagnosticoRel1: "", diagnosticoRel2: "" });
      setFormulas([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error guardando la atención");
    }
  }

  async function cerrarHC() {
    if (!confirm("¿Cerrar la historia clínica de esta admisión?\n\nDespués del cierre no se podrán registrar más notas ni escalas (solo por adenda).")) return;
    try {
      await api.post(`/api/admisiones/${admisionId}/cerrar-hc`, {});
      setExito("🔒 Historia clínica cerrada correctamente");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error cerrando la historia");
    }
  }

  const set = (campo: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm({ ...form, [campo]: e.target.value });

  if (!admision) return <p className="cargando">{error ? <span className="alerta alerta-error">{error}</span> : "Cargando admisión..."}</p>;

  const bloqueada = admision.hcCerrada || admision.estado !== "ACTIVA";

  return (
    <div>
      <h1>Historia clínica — Admisión #{admision.consecutivo}</h1>
      <p className="descripcion">
        <strong>{nombrePaciente(admision.paciente)}</strong> · {admision.paciente?.tipoDocumento} {admision.paciente?.numeroDocumento} ·{" "}
        {admision.paciente ? edad(admision.paciente.fechaNacimiento) : "—"} años · {admision.tipo.replace("_", " ")}
        {admision.paciente?.alergias && (
          <span className="badge badge-rojo" style={{ marginLeft: "0.5rem" }}>⚠️ Alergias: {admision.paciente.alergias}</span>
        )}
        {admision.hcCerrada && (
          <span className="badge badge-gris" style={{ marginLeft: "0.5rem" }}>
            🔒 H.C. cerrada{admision.fechaCierreHC ? ` el ${new Date(admision.fechaCierreHC).toLocaleDateString("es-CO")}` : ""}
          </span>
        )}
      </p>

      {error && <div className="alerta alerta-error">{error}</div>}
      {exito && <div className="alerta alerta-exito">{exito}</div>}

      {bloqueada && (
        <div className="alerta alerta-info">
          Esta historia clínica está cerrada o la admisión no está activa: los registros quedan en modo solo lectura.
        </div>
      )}

      {/* Pestañas del espacio de atención */}
      <div style={{ display: "flex", gap: "0.4rem", marginBottom: "1rem", flexWrap: "wrap" }}>
        {([
          ["evolucion", "📝 Evolución médica"],
          ["escalas", "🧠 Escalas clínicas"],
          ["notas", "👩‍⚕️ Notas de profesionales"],
          ["consentimientos", "✍️ Consentimientos"],
          ["signos", "📈 Signos vitales"],
          ["referencias", "🔀 Referencia"],
        ] as [Pestaña, string][]).map(([valor, texto]) => (
          <button
            key={valor}
            className={`btn ${pestaña === valor ? "btn-primario" : "btn-secundario"}`}
            onClick={() => setPestaña(valor)}
          >
            {texto}
          </button>
        ))}
        <div style={{ flex: 1 }} />
        {puedeCerrar && !admision.hcCerrada && (
          <button className="btn btn-peligro" onClick={cerrarHC}>🔒 Cerrar historia clínica</button>
        )}
      </div>

      {pestaña === "escalas" && <EscalasTab admisionId={admisionId!} />}
      {pestaña === "notas" && <NotasTab admisionId={admisionId!} />}
      {pestaña === "signos" && (
        <div className="tarjeta">
          <h2>📈 Evolución de signos vitales (esta admisión)</h2>
          <SignosVitalesChart muestras={signos} />
        </div>
      )}
      {pestaña === "referencias" && admision.paciente && (
        <ReferenciasTab paciente={admision.paciente} admisionId={admisionId} />
      )}
      {pestaña === "consentimientos" && admision.paciente && (
        <ConsentimientosTab paciente={admision.paciente} admisionId={admisionId} />
      )}

      {pestaña === "evolucion" && (
        <form onSubmit={guardar}>
          {!bloqueada && (
            <>
              <div className="tarjeta">
                <h2>📋 Anamnesis</h2>
                <div className="form-grid">
                  <div className="campo ancho-completo">
                    <label>Motivo de consulta *</label>
                    <textarea value={form.motivoConsulta} onChange={set("motivoConsulta")} required placeholder="Motivo por el cual el paciente consulta, en sus propias palabras" />
                  </div>
                  <div className="campo ancho-completo">
                    <label>Enfermedad actual *</label>
                    <textarea value={form.enfermedadActual} onChange={set("enfermedadActual")} required placeholder="Evolución de los síntomas, tiempo de inicio, factores agravantes..." />
                  </div>
                  <div className="campo ancho-completo">
                    <label>Antecedentes</label>
                    <textarea value={form.antecedentes} onChange={set("antecedentes")} placeholder="Personales, familiares, quirúrgicos, alérgicos..." />
                  </div>
                </div>
              </div>

              <div className="tarjeta">
                <h2>🩺 Signos vitales y examen físico</h2>
                <div className="form-grid">
                  <div className="campo">
                    <label>Tensión arterial (mmHg)</label>
                    <div style={{ display: "flex", gap: "0.3rem", alignItems: "center" }}>
                      <input
                        type="number"
                        placeholder="Sist."
                        aria-label="Tensión sistólica"
                        style={{ width: "78px", flex: "none" }}
                        value={form.tensionSistolica}
                        onChange={set("tensionSistolica")}
                      />
                      <span style={{ color: "var(--texto-suave)" }}>/</span>
                      <input
                        type="number"
                        placeholder="Diast."
                        aria-label="Tensión diastólica"
                        style={{ width: "78px", flex: "none" }}
                        value={form.tensionDiastolica}
                        onChange={set("tensionDiastolica")}
                      />
                    </div>
                  </div>
                  <div className="campo">
                    <label>Frec. cardíaca (lpm)</label>
                    <input type="number" value={form.frecuenciaCardiaca} onChange={set("frecuenciaCardiaca")} />
                  </div>
                  <div className="campo">
                    <label>Frec. respiratoria (rpm)</label>
                    <input type="number" value={form.frecuenciaRespiratoria} onChange={set("frecuenciaRespiratoria")} />
                  </div>
                  <div className="campo">
                    <label>Temperatura (°C)</label>
                    <input type="number" step="0.1" value={form.temperatura} onChange={set("temperatura")} />
                  </div>
                  <div className="campo">
                    <label>Saturación O₂ (%)</label>
                    <input type="number" value={form.saturacionO2} onChange={set("saturacionO2")} />
                  </div>
                  <div className="campo">
                    <label>Peso (kg)</label>
                    <input type="number" step="0.1" value={form.peso} onChange={set("peso")} />
                  </div>
                  <div className="campo">
                    <label>Talla (cm)</label>
                    <input type="number" step="0.1" value={form.talla} onChange={set("talla")} />
                  </div>
                  <div className="campo ancho-completo">
                    <label>Examen físico</label>
                    <textarea value={form.examenFisico} onChange={set("examenFisico")} placeholder="Hallazgos por sistemas..." />
                  </div>
                </div>
              </div>

              <div className="tarjeta">
                <h2>🔍 Diagnósticos (CIE-10)</h2>
                <div className="form-grid">
                  <div className="campo ancho-completo">
                    <label>Buscar en catálogo CIE-10</label>
                    <input
                      placeholder="Escribe el nombre de la enfermedad o el código..."
                      value={busquedaCie}
                      onChange={(e) => setBusquedaCie(e.target.value)}
                    />
                    {resultadosCie.length > 0 && (
                      <div style={{ border: "1px solid var(--borde)", borderRadius: "8px", marginTop: "0.3rem", maxHeight: "180px", overflowY: "auto" }}>
                        {resultadosCie.map((c) => (
                          <div
                            key={c.codigo}
                            style={{ padding: "0.45rem 0.7rem", cursor: "pointer", fontSize: "0.88rem" }}
                            onMouseOver={(e) => ((e.target as HTMLElement).style.background = "#f0f9ff")}
                            onMouseOut={(e) => ((e.target as HTMLElement).style.background = "")}
                            onClick={() => {
                              setForm({ ...form, diagnosticoPrincipal: c.codigo });
                              setBusquedaCie("");
                              setResultadosCie([]);
                            }}
                          >
                            <strong>{c.codigo}</strong> — {c.descripcion}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="campo">
                    <label>Diagnóstico principal (CIE-10) *</label>
                    <input value={form.diagnosticoPrincipal} onChange={set("diagnosticoPrincipal")} required placeholder="Ej: I10" />
                  </div>
                  <div className="campo">
                    <label>Diagnóstico relacionado 1</label>
                    <input value={form.diagnosticoRel1} onChange={set("diagnosticoRel1")} placeholder="Opcional" />
                  </div>
                  <div className="campo">
                    <label>Diagnóstico relacionado 2</label>
                    <input value={form.diagnosticoRel2} onChange={set("diagnosticoRel2")} placeholder="Opcional" />
                  </div>
                </div>
              </div>

              <div className="tarjeta">
                <h2>💊 Formulación médica</h2>
                {formulas.map((f, i) => (
                  <div key={i} className="form-grid" style={{ gridTemplateColumns: "1.5fr 0.8fr 1fr 1.1fr 0.6fr 0.6fr auto", gap: "0.7rem", marginBottom: "0.9rem", paddingBottom: "0.9rem", borderBottom: "1px dashed var(--borde)" }}>
                    <div className="campo">
                      <label>Medicamento</label>
                      <input value={f.medicamento} onChange={(e) => { const nf = [...formulas]; nf[i].medicamento = e.target.value; setFormulas(nf); }} placeholder="Ej: Acetaminofén" />
                    </div>
                    <div className="campo">
                      <label>¿POS?</label>
                      <select value={f.esPos ? "si" : "no"} onChange={(e) => { const nf = [...formulas]; nf[i].esPos = e.target.value === "si"; setFormulas(nf); }}>
                        <option value="si">POS</option>
                        <option value="no">NO POS</option>
                      </select>
                    </div>
                    <div className="campo">
                      <label>Dosis</label>
                      <input value={f.dosis} onChange={(e) => { const nf = [...formulas]; nf[i].dosis = e.target.value; setFormulas(nf); }} placeholder="500 mg" />
                    </div>
                    <div className="campo">
                      <label>Frecuencia</label>
                      <input value={f.frecuencia} onChange={(e) => { const nf = [...formulas]; nf[i].frecuencia = e.target.value; setFormulas(nf); }} placeholder="Cada 8 horas" />
                    </div>
                    <div className="campo">
                      <label>Días</label>
                      <input type="number" min={1} value={f.duracionDias} onChange={(e) => { const nf = [...formulas]; nf[i].duracionDias = Number(e.target.value); setFormulas(nf); }} />
                    </div>
                    <div className="campo">
                      <label>Cantidad</label>
                      <input type="number" min={1} value={f.cantidad} onChange={(e) => { const nf = [...formulas]; nf[i].cantidad = Number(e.target.value); setFormulas(nf); }} />
                    </div>
                    <div className="campo" style={{ justifyContent: "flex-end" }}>
                      <label style={{ visibility: "hidden" }}>.</label>
                      <button
                        type="button"
                        title="Quitar este medicamento"
                        className="btn btn-peligro btn-pequeno"
                        onClick={() => setFormulas(formulas.filter((_, j) => j !== i))}
                      >
                        🗑️ Quitar
                      </button>
                    </div>
                  </div>
                ))}
                <button type="button" className="btn btn-secundario btn-pequeno" onClick={() => setFormulas([...formulas, { ...FORMULA_VACIA }])}>
                  + Agregar medicamento
                </button>
              </div>

              <div className="tarjeta">
                <h2>📝 Plan de manejo</h2>
                <div className="form-grid">
                  <div className="campo ancho-completo">
                    <label>Plan de manejo / tratamiento</label>
                    <textarea value={form.planManejo} onChange={set("planManejo")} placeholder="Órdenes, tratamiento, remisiones..." />
                  </div>
                  <div className="campo">
                    <label>Incapacidad (días)</label>
                    <input type="number" min={0} value={form.incapacidadDias} onChange={set("incapacidadDias")} placeholder="0" />
                  </div>
                  <div className="campo ancho-completo">
                    <label>Recomendaciones al paciente</label>
                    <textarea value={form.recomendaciones} onChange={set("recomendaciones")} placeholder="Signos de alarma, cuidados en casa, próxima cita..." />
                  </div>
                </div>
                <div className="btn-fila">
                  <button type="submit" className="btn btn-primario">💾 Guardar en historia clínica</button>
                  <button type="button" className="btn btn-secundario" onClick={() => navigate("/admisiones")}>← Volver a admisiones</button>
                </div>
              </div>
            </>
          )}
        </form>
      )}

      {admision.atenciones && admision.atenciones.length > 0 && (
        <div className="tarjeta">
          <h2>📚 Atenciones anteriores de esta admisión</h2>
          <table className="tabla">
            <thead>
              <tr><th>Fecha</th><th>Motivo</th><th>Dx principal</th></tr>
            </thead>
            <tbody>
              {admision.atenciones.map((a) => (
                <tr key={a.id}>
                  <td>{new Date(a.fecha).toLocaleString("es-CO", { dateStyle: "short", timeStyle: "short" })}</td>
                  <td>{a.motivoConsulta.slice(0, 60)}{a.motivoConsulta.length > 60 ? "…" : ""}</td>
                  <td><span className="badge badge-azul">{a.diagnosticoPrincipal}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
