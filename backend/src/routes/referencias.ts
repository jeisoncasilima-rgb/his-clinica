// ============================================================================
// Referencia y contrarreferencia — continuidad de la atención entre IPS
// ============================================================================
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { authenticate, requireRole } from "../middleware/auth";
import { registrarAuditoria } from "../lib/auditoria";
import { nombreCompletoPaciente } from "../utils/helpers";

export const referenciasRouter = Router();
referenciasRouter.use(authenticate);

const referenciaSchema = z.object({
  pacienteId: z.string().min(1),
  admisionId: z.string().optional(),
  tipo: z.enum(["REFERENCIA", "CONTRAREFERENCIA"]),
  institucion: z.string().min(1),
  servicio: z.string().optional(),
  motivo: z.string().min(5),
  resumenClinico: z.string().min(5),
  diagnostico: z.string().min(3),
  recomendaciones: z.string().optional(),
});

// GET /api/referencias?pacienteId=xxx
referenciasRouter.get("/", async (req, res) => {
  const { pacienteId } = req.query;
  if (!pacienteId) {
    res.status(400).json({ error: "pacienteId es requerido" });
    return;
  }
  const referencias = await prisma.referencia.findMany({
    where: { pacienteId: pacienteId as string },
    orderBy: { fecha: "desc" },
  });
  res.json(referencias);
});

// POST /api/referencias — crear documento (médico o admin)
referenciasRouter.post("/", requireRole("ADMIN", "MEDICO"), async (req, res) => {
  const parsed = referenciaSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Datos inválidos", detalles: parsed.error.flatten() });
    return;
  }

  const paciente = await prisma.paciente.findUnique({ where: { id: parsed.data.pacienteId } });
  if (!paciente) {
    res.status(404).json({ error: "Paciente no encontrado" });
    return;
  }

  const referencia = await prisma.referencia.create({
    data: { ...parsed.data, profesionalNombre: req.usuario!.nombreCompleto },
  });

  registrarAuditoria(
    req,
    "CREAR",
    "REFERENCIA",
    referencia.id,
    `${parsed.data.tipo === "REFERENCIA" ? "Referencia a" : "Contrarreferencia de"} ${parsed.data.institucion} — ${nombreCompletoPaciente(paciente)}`
  );

  res.status(201).json(referencia);
});
