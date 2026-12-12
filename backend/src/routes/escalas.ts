// ============================================================================
// Escalas clínicas valoradas — el puntaje se calcula SIEMPRE en el servidor
// ============================================================================
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { authenticate, requireRole } from "../middleware/auth";
import { registrarAuditoria } from "../lib/auditoria";

export const escalasRouter = Router();
escalasRouter.use(authenticate);

// GET /api/escalas — definiciones activas (preguntas + rangos de interpretación)
escalasRouter.get("/", async (_req, res) => {
  const escalas = await prisma.escalaDefinicion.findMany({
    where: { activa: true },
    orderBy: { codigo: "asc" },
  });
  res.json(escalas);
});

// POST /api/escalas/aplicar — aplica una escala a un paciente en una admisión
const aplicarSchema = z.object({
  admisionId: z.string().min(1),
  codigoEscala: z.string().min(1),
  respuestas: z.record(z.string(), z.number()),
});

escalasRouter.post("/aplicar", requireRole("ADMIN", "MEDICO", "ENFERMERO"), async (req, res) => {
  const parsed = aplicarSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Datos inválidos", detalles: parsed.error.flatten() });
    return;
  }

  const admision = await prisma.admision.findUnique({ where: { id: parsed.data.admisionId } });
  if (!admision) {
    res.status(404).json({ error: "Admisión no encontrada" });
    return;
  }
  if (admision.hcCerrada) {
    res.status(409).json({ error: "La historia clínica está cerrada y no admite nuevos registros" });
    return;
  }

  const escala = await prisma.escalaDefinicion.findUnique({ where: { codigo: parsed.data.codigoEscala } });
  if (!escala || !escala.activa) {
    res.status(404).json({ error: "Escala no encontrada o inactiva" });
    return;
  }

  // Calcular puntaje en el servidor (nunca confiar en el cliente)
  const preguntas = escala.preguntasJson as { id: number; texto: string; opciones: { valor: number; etiqueta: string }[] }[];
  const valoresValidos = new Set(preguntas.flatMap((p) => p.opciones.map((o) => o.valor)));

  let puntaje = 0;
  const respuestasFinales: Record<string, number> = {};
  for (const p of preguntas) {
    const r = parsed.data.respuestas[String(p.id)];
    if (typeof r !== "number" || !valoresValidos.has(r)) {
      res.status(400).json({ error: `Respuesta inválida o faltante para la pregunta ${p.id}: "${p.texto}"` });
      return;
    }
    puntaje += r;
    respuestasFinales[String(p.id)] = r;
  }

  const rangos = escala.interpretacionJson as { min: number; max: number; etiqueta: string }[];
  const rango = rangos.find((r) => puntaje >= r.min && puntaje <= r.max);
  const interpretacion = rango?.etiqueta ?? "Sin interpretación definida";

  const aplicada = await prisma.escalaAplicada.create({
    data: {
      admisionId: parsed.data.admisionId,
      codigoEscala: escala.codigo,
      respuestasJson: respuestasFinales,
      puntaje,
      interpretacion,
      aplicadaPor: req.usuario!.nombreCompleto,
    },
    include: { escala: { select: { nombre: true } } },
  });

  registrarAuditoria(req, "CREAR", "ESCALA_APLICADA", aplicada.id,
    `${escala.nombre}: puntaje ${puntaje} — ${interpretacion}`);

  res.status(201).json(aplicada);
});

// GET /api/escalas/aplicadas?admisionId=xxx
escalasRouter.get("/aplicadas", async (req, res) => {
  const { admisionId } = req.query;
  if (!admisionId) {
    res.status(400).json({ error: "admisionId es requerido" });
    return;
  }
  const aplicadas = await prisma.escalaAplicada.findMany({
    where: { admisionId: admisionId as string },
    include: { escala: { select: { nombre: true, descripcion: true } } },
    orderBy: { fecha: "desc" },
  });
  res.json(aplicadas);
});
