// ============================================================================
// Notas de enfermería y otros profesionales (psicología, TO, trabajo social...)
// ============================================================================
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { authenticate, requireRole } from "../middleware/auth";
import { registrarAuditoria } from "../lib/auditoria";

export const notasRouter = Router();
notasRouter.use(authenticate);

const notaSchema = z.object({
  admisionId: z.string().min(1),
  tipo: z.enum([
    "ENFERMERIA",
    "PSICOLOGIA",
    "TERAPIA_OCUPACIONAL",
    "TRABAJO_SOCIAL",
    "NUTRICION",
    "FISIOTERAPIA",
    "PSICHIATRIA",
    "OTRO",
  ]),
  contenido: z.string().min(5, "La nota debe tener al menos 5 caracteres"),
});

// GET /api/notas?admisionId=xxx — notas de una admisión (cronológicas, más recientes primero)
notasRouter.get("/", async (req, res) => {
  const { admisionId } = req.query;
  if (!admisionId) {
    res.status(400).json({ error: "admisionId es requerido" });
    return;
  }
  const notas = await prisma.notaProfesional.findMany({
    where: { admisionId: admisionId as string },
    orderBy: { fecha: "desc" },
    take: 100,
  });
  res.json(notas);
});

// POST /api/notas — registrar nota (enfermería, psicología, etc.)
notasRouter.post("/", requireRole("ADMIN", "MEDICO", "ENFERMERO"), async (req, res) => {
  const parsed = notaSchema.safeParse(req.body);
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

  const nota = await prisma.notaProfesional.create({
    data: {
      admisionId: parsed.data.admisionId,
      tipo: parsed.data.tipo,
      autorNombre: req.usuario!.nombreCompleto,
      autorRol: req.usuario!.rol,
      contenido: parsed.data.contenido,
    },
  });

  registrarAuditoria(req, "CREAR", "NOTA", nota.id, `Nota de ${parsed.data.tipo} en admisión #${admision.consecutivo}`);

  res.status(201).json(nota);
});
