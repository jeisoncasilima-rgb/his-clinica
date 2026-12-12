// ============================================================================
// Consentimientos informados — plantillas, firma y trazabilidad
// ============================================================================
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { authenticate, requireRole } from "../middleware/auth";
import { registrarAuditoria } from "../lib/auditoria";
import { nombreCompletoPaciente } from "../utils/helpers";

export const consentimientosRouter = Router();
consentimientosRouter.use(authenticate);

// GET /api/consentimientos/plantillas — catálogo de consentimientos
consentimientosRouter.get("/plantillas", async (_req, res) => {
  const plantillas = await prisma.consentimientoPlantilla.findMany({
    where: { activa: true },
    orderBy: { nombre: "asc" },
  });
  res.json(plantillas);
});

// POST /api/consentimientos/firmar — firma de consentimiento (con o sin firma manuscrita)
const firmarSchema = z.object({
  pacienteId: z.string().min(1),
  admisionId: z.string().optional(),
  plantillaId: z.string().min(1),
  acepta: z.boolean(),
  acompananteNombre: z.string().optional(),
  acompananteParentesco: z.string().optional(),
  testigoNombre: z.string().optional(),
  firmaBase64: z.string().optional(), // data URL: "data:image/png;base64,..."
});

consentimientosRouter.post("/firmar", requireRole("ADMIN", "MEDICO", "ENFERMERO", "ADMISIONISTA"), async (req, res) => {
  const parsed = firmarSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Datos inválidos", detalles: parsed.error.flatten() });
    return;
  }

  const paciente = await prisma.paciente.findUnique({ where: { id: parsed.data.pacienteId } });
  if (!paciente) {
    res.status(404).json({ error: "Paciente no encontrado" });
    return;
  }
  const plantilla = await prisma.consentimientoPlantilla.findUnique({ where: { id: parsed.data.plantillaId } });
  if (!plantilla || !plantilla.activa) {
    res.status(404).json({ error: "Plantilla de consentimiento no encontrada" });
    return;
  }

  // La firma manuscrita (si viene) debe ser una imagen razonablemente pequeña (< 300KB)
  if (parsed.data.firmaBase64 && parsed.data.firmaBase64.length > 400_000) {
    res.status(400).json({ error: "La imagen de la firma es demasiado grande" });
    return;
  }

  const firma = await prisma.consentimientoFirmado.create({
    data: {
      pacienteId: parsed.data.pacienteId,
      admisionId: parsed.data.admisionId,
      plantillaId: parsed.data.plantillaId,
      acepta: parsed.data.acepta,
      acompananteNombre: parsed.data.acompananteNombre,
      acompananteParentesco: parsed.data.acompananteParentesco,
      testigoNombre: parsed.data.testigoNombre,
      firmaBase64: parsed.data.firmaBase64,
      firmadoPor: req.usuario!.nombreCompleto,
    },
    include: { plantilla: { select: { nombre: true } } },
  });

  registrarAuditoria(
    req,
    parsed.data.acepta ? "ACEPTAR" : "RECHAZAR",
    "CONSENTIMIENTO",
    firma.id,
    `${plantilla.nombre} — ${nombreCompletoPaciente(paciente)} (${parsed.data.acepta ? "aceptó" : "no aceptó"})`
  );

  res.status(201).json(firma);
});

// GET /api/consentimientos/firmados?pacienteId=xxx
consentimientosRouter.get("/firmados", async (req, res) => {
  const { pacienteId } = req.query;
  if (!pacienteId) {
    res.status(400).json({ error: "pacienteId es requerido" });
    return;
  }
  const firmados = await prisma.consentimientoFirmado.findMany({
    where: { pacienteId: pacienteId as string },
    include: { plantilla: { select: { nombre: true, texto: true } } },
    orderBy: { fecha: "desc" },
  });
  res.json(firmados);
});
