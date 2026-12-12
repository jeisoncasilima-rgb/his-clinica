// ============================================================================
// Helper de auditoría: registra quién hizo qué y cuándo (registro inmutable)
// ============================================================================
import type { Request } from "express";
import { prisma } from "./prisma";

interface AccionAuditoria {
  accion: string;   // CREAR | MODIFICAR | ELIMINAR | EMITIR | ANULAR | CERRAR_HC...
  entidad: string;  // PACIENTE | ADMISION | ATENCION | FACTURA...
  entidadId?: string;
  detalle?: string;
}

/**
 * Registra una acción en el log de auditoría. Nunca lanza error: si falla el
 * log, la operación principal ya se completó y no debe deshacerse por esto.
 */
export async function registrarAuditoria(req: Request, accion: string, entidad: string, entidadId: string | undefined, detalle?: string): Promise<void> {
  try {
    await prisma.auditoriaLog.create({
      data: {
        usuarioNombre: req.usuario?.nombreCompleto ?? "desconocido",
        usuarioEmail: req.usuario?.email,
        rol: req.usuario?.rol,
        accion,
        entidad,
        entidadId,
        detalle,
        ruta: `${req.method} ${req.originalUrl}`,
      },
    });
  } catch (e) {
    console.error("⚠️  No se pudo registrar en auditoría:", e);
  }
}
