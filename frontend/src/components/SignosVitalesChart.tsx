import { useMemo, useState } from "react";

export interface MuestraSignos {
  fecha: string;
  tensionSistolica?: number | null;
  tensionDiastolica?: number | null;
  frecuenciaCardiaca?: number | null;
  frecuenciaRespiratoria?: number | null;
  temperatura?: number | null;
  saturacionO2?: number | null;
  peso?: number | null;
}

const SERIES = [
  { clave: "tensionSistolica", etiqueta: "TAS (mmHg)", color: "#dc2626" },
  { clave: "tensionDiastolica", etiqueta: "TAD (mmHg)", color: "#f59e0b" },
  { clave: "frecuenciaCardiaca", etiqueta: "FC (lpm)", color: "#0ea89e" },
  { clave: "frecuenciaRespiratoria", etiqueta: "FR (rpm)", color: "#8b5cf6" },
  { clave: "temperatura", etiqueta: "Temp (°C)", color: "#ea580c" },
  { clave: "saturacionO2", etiqueta: "SpO₂ (%)", color: "#1f8ac0" },
  { clave: "peso", etiqueta: "Peso (kg)", color: "#475569" },
] as const;

/** Gráfica de evolución de signos vitales (SVG puro, sin dependencias) */
export default function SignosVitalesChart({ muestras, altura = 260 }: { muestras: MuestraSignos[]; altura?: number }) {
  const [activas, setActivas] = useState<Set<string>>(new Set(["tensionSistolica", "tensionDiastolica", "frecuenciaCardiaca", "temperatura"]));

  const datos = useMemo(
    () => muestras.filter((m) => SERIES.some((s) => m[s.clave as keyof MuestraSignos] != null)),
    [muestras]
  );

  const ANCHO = 900;
  const PAD = { izq: 52, der: 16, sup: 18, inf: 42 };
  const wUtil = ANCHO - PAD.izq - PAD.der;
  const hUtil = altura - PAD.sup - PAD.inf;

  const { escalasY, puntos } = useMemo(() => {
    if (datos.length === 0) return { escalasY: null, puntos: {} };

    // Dominio Y: mínimo y máximo global de las series activas
    const valores = datos.flatMap((m) =>
      SERIES.filter((s) => activas.has(s.clave)).map((s) => m[s.clave as keyof MuestraSignos] as number)
    ).filter((v) => v != null);
    if (valores.length === 0) return { escalasY: null, puntos: [] };

    let min = Math.min(...valores);
    let max = Math.max(...valores);
    const margen = (max - min) * 0.15 || 5;
    min = Math.max(0, Math.floor(min - margen));
    max = Math.ceil(max + margen);

    const x = (i: number) => PAD.izq + (datos.length === 1 ? wUtil / 2 : (i / (datos.length - 1)) * wUtil);
    const y = (v: number) => PAD.sup + hUtil - ((v - min) / (max - min)) * hUtil;

    const pts: Record<string, { x: number; y: number }[]> = {};
    for (const s of SERIES) {
      if (!activas.has(s.clave)) continue;
      const serie: { x: number; y: number }[] = [];
      datos.forEach((m, i) => {
        const v = m[s.clave as keyof MuestraSignos] as number | null | undefined;
        if (v != null) serie.push({ x: x(i), y: y(v) });
      });
      if (serie.length > 0) pts[s.clave] = serie;
    }
    return { escalasY: { min, max }, puntos: pts };
  }, [datos, activas, altura]);

  if (datos.length === 0) {
    return <p className="vacio">No hay signos vitales registrados para graficar</p>;
  }

  const lineasGrid = escalasY ? [0, 0.25, 0.5, 0.75, 1].map((f) => PAD.sup + hUtil - f * hUtil) : [];

  return (
    <div>
      {/* Selector de series */}
      <div style={{ display: "flex", gap: "0.7rem", flexWrap: "wrap", marginBottom: "0.6rem" }}>
        {SERIES.map((s) => {
          const on = activas.has(s.clave);
          return (
            <label key={s.clave} style={{ display: "flex", alignItems: "center", gap: "0.3rem", fontSize: "0.82rem", cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={on}
                onChange={() => {
                  const n = new Set(activas);
                  if (on) n.delete(s.clave);
                  else n.add(s.clave);
                  setActivas(n);
                }}
              />
              <span style={{ color: s.color, fontWeight: 700 }}>●</span> {s.etiqueta}
            </label>
          );
        })}
      </div>

      <div style={{ overflowX: "auto" }}>
        <svg viewBox={`0 0 ${ANCHO} ${altura}`} style={{ width: "100%", minWidth: "640px", background: "#fff", border: "1px solid var(--borde)", borderRadius: "8px" }}>
          {/* Cuadrícula y eje Y */}
          {escalasY && lineasGrid.map((ly, i) => (
            <g key={i}>
              <line x1={PAD.izq} x2={ANCHO - PAD.der} y1={ly} y2={ly} stroke="#e2e8f0" strokeWidth={1} />
              <text x={PAD.izq - 8} y={ly + 4} textAnchor="end" fontSize={11} fill="#64748b">
                {Math.round(escalasY.max - (i / 4) * (escalasY.max - escalasY.min))}
              </text>
            </g>
          ))}

          {/* Eje X: fechas */}
          {datos.map((m, i) => {
            const x = PAD.izq + (datos.length === 1 ? wUtil / 2 : (i / (datos.length - 1)) * wUtil);
            const mostrar = datos.length <= 8 || i % Math.ceil(datos.length / 8) === 0;
            return mostrar ? (
              <text key={i} x={x} y={altura - 14} textAnchor="middle" fontSize={11} fill="#64748b">
                {new Date(m.fecha).toLocaleDateString("es-CO", { day: "2-digit", month: "short" })}
              </text>
            ) : null;
          })}

          {/* Series */}
          {escalasY && Object.entries(puntos).map(([clave, serie]) => {
            const s = SERIES.find((x) => x.clave === clave)!;
            const path = serie.map((p) => `${p.x},${p.y}`).join(" ");
            return (
              <g key={clave}>
                <polyline points={path} fill="none" stroke={s.color} strokeWidth={2.2} strokeLinejoin="round" />
                {serie.map((p, i) => (
                  <circle key={i} cx={p.x} cy={p.y} r={3.4} fill={s.color} />
                ))}
              </g>
            );
          })}
        </svg>
      </div>
      <p style={{ fontSize: "0.78rem", color: "var(--texto-suave)", marginTop: "0.4rem" }}>
        {datos.length} medición(es) · Series visibles: {activas.size}
      </p>
    </div>
  );
}
