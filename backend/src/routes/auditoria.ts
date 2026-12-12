// ============================================================================
// Auditoría — trazabilidad completa (requisito del estándar de habilitación)
// ============================================================================
import { Router } from "express";
import { prisma } from "../lib/prisma";
import { authenticate, requireRole } from "../middleware/auth";

export const auditoriaRouter = Router();
auditoriaRouter.use(authenticate);

// POST /api/auditoria/registrar — registra eventos generados desde la interfaz
// (solo acciones de la lista blanca, ej: impresión de historia clínica)
// Nota: declarado ANTES del use(requireRole) para que cualquier rol autenticado
// pueda registrar impresiones de HC, que son eventos auditablemente sensibles.
const ACCIONES_FRONTEND = ["IMPRIMIR_HC", "DESCARGAR_RIPS"];

auditoriaRouter.post("/registrar", async (req, res) => {
  const { accion, entidad, entidadId, detalle } = req.body ?? {};
  if (!ACCIONES_FRONTEND.includes(accion)) {
    res.status(400).json({ error: "Acción no permitida para registro desde la interfaz" });
    return;
  }
  const log = await prisma.auditoriaLog.create({
    data: {
      usuarioNombre: req.usuario!.nombreCompleto,
      usuarioEmail: req.usuario!.email,
      rol: req.usuario!.rol,
      accion,
      entidad: String(entidad || "HC").slice(0, 50),
      entidadId: entidadId ? String(entidadId) : undefined,
      detalle: detalle ? String(detalle).slice(0, 500) : undefined,
      ruta: "frontend",
    },
  });
  res.status(201).json({ id: log.id });
});

// A partir de aquí, la consulta de auditoría es exclusiva del admin
auditoriaRouter.use(requireRole("ADMIN"));

// GET /api/auditoria?entidad=PACIENTE&entidadId=xxx&limite=100
auditoriaRouter.get("/", async (req, res) => {
  const { entidad, entidadId, limite } = req.query;
  const n = Math.min(parseInt((limite as string) || "100", 10) || 100, 500);

  const logs = await prisma.auditoriaLog.findMany({
    where: {
      ...(entidad && { entidad: entidad as string }),
      ...(entidadId && { entidadId: entidadId as string }),
    },
    orderBy: { createdAt: "desc" },
    take: n,
  });
  res.json(logs);
});
