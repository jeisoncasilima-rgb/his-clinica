import { useEffect, useState } from "react";
import { api } from "../api";
import { useSesion, usePermiso } from "../App";
import type { NotaProfesional, TipoNota } from "../types";

interface Props {
  admisionId: string;
}

const TIPOS: { valor: TipoNota; etiqueta: string }[] = [
  { valor: "ENFERMERIA", etiqueta: "Enfermería" },
  { valor: "PSICOLOGIA", etiqueta: "Psicología" },
  { valor: "TERAPIA_OCUPACIONAL", etiqueta: "Terapia ocupacional" },
  { valor: "TRABAJO_SOCIAL", etiqueta: "Trabajo social" },
  { valor: "NUTRICION", etiqueta: "Nutrición" },
  { valor: "FISIOTERAPIA", etiqueta: "Fisioterapia" },
  { valor: "PSICHIATRIA", etiqueta: "Psiquiatría" },
  { valor: "OTRO", etiqueta: "Otro" },
];

const TIPO_BADGE: Record<string, string> = {
  ENFERMERIA: "badge-azul",
  PSICOLOGIA: "badge-verde",
  PSICHIATRIA: "badge-rojo",
  NUTRICION: "badge-ambar",
  TERAPIA_OCUPACIONAL: "badge-gris",
  TRABAJO_SOCIAL: "badge-gris",
  FISIOTERAPIA: "badge-gris",
  OTRO: "badge-gris",
};

/** Pestaña de notas de enfermería y otros profesionales de la salud */
export default function NotasTab({ admisionId }: Props) {
  const { usuario } = useSesion();
  const puedeEscribir = usePermiso("ADMIN", "MEDICO", "ENFERMERO");
  const [notas, setNotas] = useState<NotaProfesional[]>([]);
  const [tipo, setTipo] = useState<TipoNota>(
    usuario?.rol === "ENFERMERO" ? "ENFERMERIA" : "PSICOLOGIA"
  );
  const [contenido, setContenido] = useState("");
  const [error, setError] = useState("");
  const [exito, setExito] = useState("");

  async function cargar() {
    try {
      setNotas(await api.get<NotaProfesional[]>(`/api/notas?admisionId=${admisionId}`));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error cargando notas");
    }
  }

  useEffect(() => {
    cargar();
  }, [admisionId]);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setExito("");
    try {
      await api.post("/api/notas", { admisionId, tipo, contenido });
      setExito("Nota registrada en la historia clínica");
      setContenido("");
      cargar();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error guardando la nota");
    }
  }

  return (
    <div>
      {error && <div className="alerta alerta-error">{error}</div>}
      {exito && <div className="alerta alerta-exito">{exito}</div>}

      {puedeEscribir && (
        <div className="tarjeta">
          <h2>✍️ Nueva nota</h2>
          <form onSubmit={guardar}>
            <div className="form-grid">
              <div className="campo">
                <label>Tipo de nota</label>
                <select value={tipo} onChange={(e) => setTipo(e.target.value as TipoNota)}>
                  {TIPOS.map((t) => (
                    <option key={t.valor} value={t.valor}>{t.etiqueta}</option>
                  ))}
                </select>
              </div>
              <div className="campo ancho-completo">
                <label>Contenido de la nota *</label>
                <textarea
                  value={contenido}
                  onChange={(e) => setContenido(e.target.value)}
                  required
                  rows={5}
                  placeholder={
                    tipo === "ENFERMERIA"
                      ? "Ej: 07:00 — Paciente tranquilo, acepta dieta. Signos vitales estables. Se administra medicamento formulado. Permanece con acompañante..."
                      : "Ej: Sesión de psicoterapia individual, 45 minutos. El paciente refiere mejoría en el patrón del sueño..."
                  }
                />
              </div>
            </div>
            <div className="btn-fila">
              <button type="submit" className="btn btn-primario">Guardar nota</button>
            </div>
          </form>
        </div>
      )}

      <div className="tarjeta">
        <h2>Notas registradas ({notas.length})</h2>
        {notas.length === 0 ? (
          <p className="vacio">Aún no hay notas en esta admisión</p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "0.9rem" }}>
            {notas.map((n) => (
              <div key={n.id} style={{ border: "1px solid var(--borde)", borderRadius: "8px", padding: "0.9rem", background: "#fff" }}>
                <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "0.4rem", marginBottom: "0.4rem" }}>
                  <span className={`badge ${TIPO_BADGE[n.tipo]}`}>{n.tipo.replace("_", " ")}</span>
                  <small style={{ color: "var(--texto-suave)" }}>
                    {new Date(n.fecha).toLocaleString("es-CO", { dateStyle: "short", timeStyle: "short" })} — {n.autorNombre}
                  </small>
                </div>
                <p style={{ fontSize: "0.9rem", whiteSpace: "pre-wrap" }}>{n.contenido}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
