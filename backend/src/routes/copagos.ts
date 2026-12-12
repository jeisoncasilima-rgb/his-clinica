// ============================================================================
// Copagos y cuotas moderadoras automáticas (Res. 5261 y ss.)
//
// Las reglas están parametrizadas por vigencia (tabla ParametrosCopago) para
// que el admin las actualice cuando el Ministerio cambie valores o el SMMLV.
// Reglas por defecto sembradas (confirmar con la resolución vigente):
//   - PARTICULAR:    paga el 100% del valor del servicio
//   - CONTRIBUTIVO:  cuota moderadora del 15% del valor, tope 1 SMMLV
//   - SUBSIDIADO:    valor fijo según tipo de servicio (rangosJson)
//   - ESPECIAL:      sin cuota
// ============================================================================
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { authenticate } from "../middleware/auth";

export const copagosRouter = Router();
copagosRouter.use(authenticate);

const TIPO_SERVICIO = ["CONSULTA", "PROCEDIMIENTO", "HOSPITALIZACION", "LABORATORIO", "IMAGENOLOGIA", "OTRO"] as const;

// GET /api/copagos/parametros — parámetros vigentes (para mostrar en pantalla)
copagosRouter.get("/parametros", async (_req, res) => {
  const vigencia = new Date().getFullYear();
  const p =
    (await prisma.parametrosCopago.findUnique({ where: { vigencia } })) ??
    (await prisma.parametrosCopago.findFirst({ orderBy: { vigencia: "desc" } }));
  if (!p) {
    res.status(404).json({ error: "No hay parámetros de copago configurados" });
    return;
  }
  res.json(p);
});

// POST /api/copagos/calcular — calcula el copago sugerido
const calcularSchema = z.object({
  regimen: z.enum(["CONTRIBUTIVO", "SUBSIDIADO", "ESPECIAL", "PARTICULAR"]),
  tipoServicio: z.enum(TIPO_SERVICIO),
  valorServicio: z.number().min(0),
});

copagosRouter.post("/calcular", async (req, res) => {
  const parsed = calcularSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Datos inválidos: se requieren regimen, tipoServicio y valorServicio" });
    return;
  }
  const { regimen, tipoServicio, valorServicio } = parsed.data;

  const vigencia = new Date().getFullYear();
  const p =
    (await prisma.parametrosCopago.findUnique({ where: { vigencia } })) ??
    (await prisma.parametrosCopago.findFirst({ orderBy: { vigencia: "desc" } }));
  if (!p) {
    res.status(500).json({ error: "No hay parámetros de copago configurados" });
    return;
  }
  const rangos = p.rangosJson as {
    subsidiado?: Record<string, number>;
    contributivo?: { porcentaje?: number; topeSmmlv?: number };
  };

  let valor = 0;
  let regla = "";

  switch (regimen) {
    case "PARTICULAR":
      valor = valorServicio;
      regla = "Paciente particular: paga el 100% del servicio";
      break;
    case "CONTRIBUTIVO": {
      const porcentaje = rangos.contributivo?.porcentaje ?? 15;
      const tope = (rangos.contributivo?.topeSmmlv ?? 1) * p.smmlv;
      valor = Math.min(Math.round(valorServicio * (porcentaje / 100)), Math.round(tope));
      regla = `Contributivo: ${porcentaje}% del valor del servicio, tope ${(rangos.contributivo?.topeSmmlv ?? 1)} SMMLV ($${Math.round(tope).toLocaleString("es-CO")})`;
      break;
    }
    case "SUBSIDIADO": {
      valor = rangos.subsidiado?.[tipoServicio] ?? rangos.subsidiado?.["CONSULTA"] ?? 0;
      regla = `Subsidiado: cuota fija por tipo de servicio (${tipoServicio})`;
      break;
    }
    case "ESPECIAL":
      valor = 0;
      regla = "Régimen especial: sin cuota moderadora";
      break;
  }

  res.json({ valor, regla, vigencia: p.vigencia, smmlv: p.smmlv });
});
