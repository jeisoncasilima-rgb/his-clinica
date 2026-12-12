import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { authenticate, requireRole } from "../middleware/auth";

export const citasRouter = Router();
citasRouter.use(authenticate);

const citaSchema = z.object({
  pacienteId: z.string().min(1),
  profesionalId: z.string().min(1),
  fechaHora: z.string(), // ISO datetime
  duracionMin: z.number().int().min(5).max(240).default(20),
  motivo: z.string().optional(),
  notas: z.string().optional(),
});

// GET /api/citas?fecha=2026-10-01&profesionalId=xxx — agenda del día
citasRouter.get("/", async (req, res) => {
  const { fecha, profesionalId } = req.query;
  const where: Record<string, unknown> = {};

  if (fecha) {
    const inicio = new Date(`${fecha}T00:00:00`);
    const fin = new Date(`${fecha}T23:59:59`);
    where.fechaHora = { gte: inicio, lte: fin };
  }
  if (profesionalId) where.profesionalId = profesionalId;

  // Un médico SOLO ve su propia agenda (forzado por el backend)
  if (req.usuario?.rol === "MEDICO" && req.usuario.profesionalId) {
    where.profesionalId = req.usuario.profesionalId;
  }

  const citas = await prisma.cita.findMany({
    where,
    include: { paciente: true, profesional: true },
    orderBy: { fechaHora: "asc" },
  });
  res.json(citas);
});

// Programar citas: recepción y admin (el médico no agenda)
citasRouter.post("/", requireRole("ADMIN", "ADMISIONISTA"), async (req, res) => {
  const parsed = citaSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Datos inválidos", detalles: parsed.error.flatten() });
    return;
  }
  const fechaHora = new Date(parsed.data.fechaHora);

  // Validar que no haya cruce de agenda para el profesional
  const cruce = await prisma.cita.findFirst({
    where: {
      profesionalId: parsed.data.profesionalId,
      estado: { in: ["PROGRAMADA", "CONFIRMADA"] },
      fechaHora: {
        gte: new Date(fechaHora.getTime() - parsed.data.duracionMin * 60000),
        lt: new Date(fechaHora.getTime() + parsed.data.duracionMin * 60000),
      },
    },
  });
  if (cruce) {
    res.status(409).json({ error: "El profesional ya tiene una cita en ese horario" });
    return;
  }

  const cita = await prisma.cita.create({
    data: { ...parsed.data, fechaHora },
    include: { paciente: true, profesional: true },
  });
  res.status(201).json(cita);
});

// Cambiar estado: recepción confirma/cancela; médico marca ATENDIDA al iniciar consulta
citasRouter.patch("/:id/estado", requireRole("ADMIN", "ADMISIONISTA", "MEDICO"), async (req, res) => {
  const estadoSchema = z.object({
    estado: z.enum(["PROGRAMADA", "CONFIRMADA", "ATENDIDA", "CANCELADA", "NO_ASISTIO"]),
  });
  const parsed = estadoSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Estado inválido" });
    return;
  }
  try {
    const cita = await prisma.cita.update({
      where: { id: req.params.id },
      data: { estado: parsed.data.estado },
      include: { paciente: true, profesional: true },
    });
    res.json(cita);
  } catch {
    res.status(404).json({ error: "Cita no encontrada" });
  }
});

// Reprogramar cita: recepción y admin
citasRouter.patch("/:id", requireRole("ADMIN", "ADMISIONISTA"), async (req, res) => {
  const parsed = citaSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Datos inválidos", detalles: parsed.error.flatten() });
    return;
  }
  try {
    const cita = await prisma.cita.update({
      where: { id: req.params.id },
      data: {
        ...parsed.data,
        ...(parsed.data.fechaHora && { fechaHora: new Date(parsed.data.fechaHora) }),
      },
      include: { paciente: true, profesional: true },
    });
    res.json(cita);
  } catch {
    res.status(404).json({ error: "Cita no encontrada" });
  }
});
