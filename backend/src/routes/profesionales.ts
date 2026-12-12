import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { authenticate, requireRole } from "../middleware/auth";
import { registrarAuditoria } from "../lib/auditoria";

export const profesionalesRouter = Router();
profesionalesRouter.use(authenticate);

const profesionalSchema = z.object({
  tipoDocumento: z.enum(["CC", "TI", "CE", "RC", "PA", "MS", "AS", "PT"]).default("CC"),
  numeroDocumento: z.string().min(3),
  nombres: z.string().min(1),
  apellidos: z.string().min(1),
  registroMedico: z.string().optional(),
  especialidad: z.string().optional(),
});

// GET /api/profesionales — lista (la firma solo se envía a admin o al usuario vinculado)
profesionalesRouter.get("/", async (req, res) => {
  const profesionales = await prisma.profesional.findMany({
    where: { activo: true },
    orderBy: { apellidos: "asc" },
  });
  const esAdmin = req.usuario?.rol === "ADMIN";
  res.json(
    profesionales.map((p) => ({
      ...p,
      // Ocultar la firma a quien no corresponde (no es dato secreto, pero evita ruido)
      firmaBase64: esAdmin || req.usuario?.profesionalId === p.id ? p.firmaBase64 : undefined,
    }))
  );
});

// PATCH /api/profesionales/:id/firma — guardar la firma del profesional
// (admin, o el propio profesional desde su usuario vinculado)
const firmaSchema = z.object({ firmaBase64: z.string().optional() });

profesionalesRouter.patch("/:id/firma", async (req, res) => {
  const parsed = firmaSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Datos inválidos" });
    return;
  }
  const autorizado =
    req.usuario?.rol === "ADMIN" || req.usuario?.profesionalId === req.params.id;
  if (!autorizado) {
    res.status(403).json({ error: "Solo el admin o el propio profesional puede actualizar esta firma" });
    return;
  }
  const firma = parsed.data.firmaBase64;
  if (firma && (firma.length > 400_000 || !firma.startsWith("data:image/"))) {
    res.status(400).json({ error: "La firma debe ser una imagen de máximo 300KB" });
    return;
  }
  try {
    const profesional = await prisma.profesional.update({
      where: { id: req.params.id },
      data: { firmaBase64: firma ?? null },
    });
    registrarAuditoria(req, "MODIFICAR", "PROFESIONAL", profesional.id,
      `${firma ? "Actualización" : "Eliminación"} de firma del profesional ${profesional.nombres} ${profesional.apellidos}`);
    res.json({ id: profesional.id, firmaBase64: profesional.firmaBase64 });
  } catch {
    res.status(404).json({ error: "Profesional no encontrado" });
  }
});

// GET /api/profesionales/:id/firma — para estampar la firma en documentos impresos
profesionalesRouter.get("/:id/firma", async (req, res) => {
  const p = await prisma.profesional.findUnique({
    where: { id: req.params.id },
    select: { firmaBase64: true, nombres: true, apellidos: true, registroMedico: true },
  });
  if (!p) {
    res.status(404).json({ error: "Profesional no encontrado" });
    return;
  }
  res.json(p);
});

profesionalesRouter.post("/", requireRole("ADMIN"), async (req, res) => {
  const parsed = profesionalSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Datos inválidos", detalles: parsed.error.flatten() });
    return;
  }
  const profesional = await prisma.profesional.create({ data: parsed.data });
  res.status(201).json(profesional);
});

// NOTA: La gestión de usuarios (crear, roles, activar/desactivar) está en /api/usuarios
