// ============================================================================
// Cartera: radicación de cuentas a las EPS, gestión de glosas y pagos
// ============================================================================
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { authenticate, requireRole } from "../middleware/auth";
import { registrarAuditoria } from "../lib/auditoria";

export const carteraRouter = Router();
carteraRouter.use(authenticate, requireRole("ADMIN", "FACTURADOR"));

/** Genera el siguiente número de cuenta CTA-0001 */
async function siguienteNumero(): Promise<string> {
  const ultima = await prisma.cuentaCobro.findFirst({ orderBy: { numero: "desc" } });
  const n = ultima ? parseInt(ultima.numero.replace("CTA-", ""), 10) + 1 : 1;
  return `CTA-${String(n).padStart(4, "0")}`;
}

// GET /api/cartera — cuentas radicadas
carteraRouter.get("/", async (req, res) => {
  const { estado, entidad } = req.query;
  const cuentas = await prisma.cuentaCobro.findMany({
    where: {
      ...(estado && { estado: estado as never }),
      ...(entidad && { entidad: { contains: entidad as string, mode: "insensitive" } }),
    },
    include: { convenio: { select: { nombre: true } }, _count: { select: { facturas: true, glosas: true } } },
    orderBy: { fechaRadicacion: "desc" },
  });
  res.json(cuentas);
});

// GET /api/cartera/:id — detalle con facturas y glosas
carteraRouter.get("/:id", async (req, res) => {
  const cuenta = await prisma.cuentaCobro.findUnique({
    where: { id: req.params.id },
    include: {
      convenio: { select: { nombre: true, entidad: true } },
      facturas: { include: { paciente: { select: { primerNombre: true, primerApellido: true, numeroDocumento: true } } } },
      glosas: { orderBy: { fechaGlosa: "desc" } },
    },
  });
  if (!cuenta) {
    res.status(404).json({ error: "Cuenta no encontrada" });
    return;
  }
  res.json(cuenta);
});

// POST /api/cartera — radicar cuenta con facturas emitidas sin cuenta
const radicarSchema = z.object({
  convenioId: z.string().optional(),
  entidad: z.string().min(1),
  facturaIds: z.array(z.string()).min(1),
  observaciones: z.string().optional(),
});

carteraRouter.post("/", async (req, res) => {
  const parsed = radicarSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Datos inválidos", detalles: parsed.error.flatten() });
    return;
  }

  // Validar que las facturas estén EMITIDAS y sin cuenta asignada
  const facturas = await prisma.factura.findMany({
    where: { id: { in: parsed.data.facturaIds } },
  });
  const invalidas = facturas.filter((f) => f.estado !== "EMITIDA" || f.cuentaId);
  if (invalidas.length > 0) {
    res.status(409).json({
      error: `Solo se pueden radicarse facturas EMITIDAS y sin cuenta. Inválidas: ${invalidas.map((f) => f.numero).join(", ")}`,
    });
    return;
  }

  const valorRadicado = facturas.reduce((s, f) => s + f.total, 0);
  const numero = await siguienteNumero();

  const cuenta = await prisma.$transaction(async (tx) => {
    const nueva = await tx.cuentaCobro.create({
      data: {
        numero,
        convenioId: parsed.data.convenioId,
        entidad: parsed.data.entidad,
        valorRadicado,
        observaciones: parsed.data.observaciones,
      },
    });
    await tx.factura.updateMany({
      where: { id: { in: parsed.data.facturaIds } },
      data: { cuentaId: nueva.id, estado: "RADICADA" },
    });
    return nueva;
  });

  registrarAuditoria(req, "CREAR", "CUENTA_COBRO", cuenta.id,
    `Radicación ${numero} a ${parsed.data.entidad} por $${valorRadicado.toLocaleString("es-CO")} (${facturas.length} facturas)`);

  res.status(201).json({ ...cuenta, facturasRadicadas: facturas.length });
});

// POST /api/cartera/:id/glosa — registrar glosa de la EPS
const glosaSchema = z.object({
  facturaId: z.string().optional(),
  codigoMotivo: z.string().min(1).max(5),
  motivo: z.string().min(5),
  valorGlosado: z.number().min(1),
});

carteraRouter.post("/:id/glosa", async (req, res) => {
  const parsed = glosaSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Datos inválidos", detalles: parsed.error.flatten() });
    return;
  }
  const cuenta = await prisma.cuentaCobro.findUnique({ where: { id: req.params.id } });
  if (!cuenta) {
    res.status(404).json({ error: "Cuenta no encontrada" });
    return;
  }
  if (cuenta.estado === "PAGADA" || cuenta.estado === "CERRADA") {
    res.status(409).json({ error: "La cuenta ya está cerrada, no admite glosas" });
    return;
  }

  const glosa = await prisma.glosa.create({
    data: {
      cuentaId: cuenta.id,
      facturaId: parsed.data.facturaId,
      codigoMotivo: parsed.data.codigoMotivo.toUpperCase(),
      motivo: parsed.data.motivo,
      valorGlosado: parsed.data.valorGlosado,
    },
  });

  const actualizada = await prisma.cuentaCobro.update({
    where: { id: cuenta.id },
    data: {
      valorGlosado: { increment: parsed.data.valorGlosado },
      estado: "GLOSADA",
    },
    include: { glosas: true },
  });

  registrarAuditoria(req, "CREAR", "GLOSA", glosa.id,
    `Glosa ${parsed.data.codigoMotivo} por $${parsed.data.valorGlosado.toLocaleString("es-CO")} en cuenta ${cuenta.numero}`);

  res.status(201).json({ glosa, cuenta: actualizada });
});

// POST /api/cartera/glosa/:id/responder — responder a la glosa con soportes
const respuestaSchema = z.object({
  respuesta: z.string().min(5),
  valorAceptado: z.number().min(0), // 0 = glosa levantada por completo
  levantada: z.boolean(), // true = la EPS aceptó la respuesta
});

carteraRouter.post("/glosa/:id/responder", async (req, res) => {
  const parsed = respuestaSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Datos inválidos", detalles: parsed.error.flatten() });
    return;
  }
  const glosa = await prisma.glosa.findUnique({ where: { id: req.params.id } });
  if (!glosa) {
    res.status(404).json({ error: "Glosa no encontrada" });
    return;
  }
  if (glosa.estado !== "RADICADA") {
    res.status(409).json({ error: "Esta glosa ya fue respondida" });
    return;
  }

  const nuevoEstado = parsed.data.levantada
    ? parsed.data.valorAceptado > 0 ? "PARCIAL" : "LEVANTADA"
    : "ACEPTADA";

  const [glosaAct] = await prisma.$transaction([
    prisma.glosa.update({
      where: { id: glosa.id },
      data: {
        respuesta: parsed.data.respuesta,
        valorAceptado: parsed.data.valorAceptado,
        estado: nuevoEstado,
        fechaRespuesta: new Date(),
      },
    }),
    prisma.cuentaCobro.update({
      where: { id: glosa.cuentaId },
      data: { valorAceptado: { increment: parsed.data.valorAceptado } },
    }),
  ]);

  registrarAuditoria(req, "MODIFICAR", "GLOSA", glosa.id,
    `Respuesta a glosa ${glosa.codigoMotivo} — ${nuevoEstado}, valor aceptado $${parsed.data.valorAceptado.toLocaleString("es-CO")}`);

  res.json(glosaAct);
});

// POST /api/cartera/:id/pagar — registrar pago de la cuenta
const pagoSchema = z.object({ valorPagado: z.number().min(1) });

carteraRouter.post("/:id/pagar", async (req, res) => {
  const parsed = pagoSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Valor de pago inválido" });
    return;
  }
  const cuenta = await prisma.cuentaCobro.findUnique({ where: { id: req.params.id } });
  if (!cuenta) {
    res.status(404).json({ error: "Cuenta no encontrada" });
    return;
  }
  const actualizada = await prisma.cuentaCobro.update({
    where: { id: cuenta.id },
    data: {
      valorPagado: { increment: parsed.data.valorPagado },
      estado: "PAGADA",
    },
  });
  registrarAuditoria(req, "PAGAR", "CUENTA_COBRO", cuenta.id,
    `Pago de $${parsed.data.valorPagado.toLocaleString("es-CO")} en cuenta ${cuenta.numero}`);
  res.json(actualizada);
});

// GET /api/cartera/resumen/general — cartera consolidada por entidad con envejecimiento
carteraRouter.get("/resumen/general", async (_req, res) => {
  const cuentas = await prisma.cuentaCobro.findMany({
    where: { estado: { notIn: ["CERRADA"] } },
    orderBy: { fechaRadicacion: "asc" },
  });

  const porEntidad = new Map<string, { entidad: string; radicado: number; glosado: number; aceptado: number; pagado: number; porCobrar: number; dias: { d30: number; d60: number; d90: number; mas90: number } }>();

  for (const c of cuentas) {
    const e = porEntidad.get(c.entidad) ?? {
      entidad: c.entidad, radicado: 0, glosado: 0, aceptado: 0, pagado: 0, porCobrar: 0,
      dias: { d30: 0, d60: 0, d90: 0, mas90: 0 },
    };
    e.radicado += c.valorRadicado;
    e.glosado += c.valorGlosado;
    e.aceptado += c.valorAceptado;
    e.pagado += c.valorPagado;
    const saldo = Math.max(0, c.valorRadicado - c.valorAceptado - c.valorPagado);
    e.porCobrar += saldo;

    const dias = Math.floor((Date.now() - new Date(c.fechaRadicacion).getTime()) / 86_400_000);
    if (dias <= 30) e.dias.d30 += saldo;
    else if (dias <= 60) e.dias.d60 += saldo;
    else if (dias <= 90) e.dias.d90 += saldo;
    else e.dias.mas90 += saldo;

    porEntidad.set(c.entidad, e);
  }

  res.json(Array.from(porEntidad.values()).sort((a, b) => b.porCobrar - a.porCobrar));
});
