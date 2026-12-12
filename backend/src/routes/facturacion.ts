import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { authenticate, requireRole } from "../middleware/auth";
import { generarRipsJson } from "../utils/rips";
import { numeroFactura, nombreCompletoPaciente } from "../utils/helpers";
import { registrarAuditoria } from "../lib/auditoria";

export const facturacionRouter = Router();
facturacionRouter.use(authenticate);

const itemSchema = z.object({
  tipo: z.enum(["CONSULTA", "PROCEDIMIENTO", "MEDICAMENTO", "OTRO"]).default("CONSULTA"),
  codigo: z.string().optional(), // CUPS
  descripcion: z.string().min(1),
  cantidad: z.number().int().min(1).default(1),
  valorUnitario: z.number().min(0),
});

const facturaSchema = z.object({
  pacienteId: z.string().min(1),
  admisionId: z.string().optional(),
  convenioId: z.string().optional(),
  copago: z.number().min(0).default(0),
  notas: z.string().optional(),
  items: z.array(itemSchema).min(1),
});

// Consultar facturas: facturación y admin (recepción no ve facturación)
facturacionRouter.get("/", requireRole("FACTURADOR", "ADMIN"), async (req, res) => {
  const { estado } = req.query;
  const facturas = await prisma.factura.findMany({
    where: estado ? { estado: estado as never } : {},
    include: {
      paciente: true,
      convenio: true,
      items: true,
    },
    orderBy: { fecha: "desc" },
    take: 100,
  });
  res.json(facturas);
});

facturacionRouter.get("/:id", requireRole("FACTURADOR", "ADMIN"), async (req, res) => {
  const factura = await prisma.factura.findUnique({
    where: { id: req.params.id },
    include: { paciente: true, convenio: true, items: true, rips: true },
  });
  if (!factura) {
    res.status(404).json({ error: "Factura no encontrada" });
    return;
  }
  res.json(factura);
});

// Crear facturas: solo facturación y admin
facturacionRouter.post("/", requireRole("FACTURADOR", "ADMIN"), async (req, res) => {
  const parsed = facturaSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Datos inválidos", detalles: parsed.error.flatten() });
    return;
  }

  const subtotal = parsed.data.items.reduce((s, i) => s + i.cantidad * i.valorUnitario, 0);

  const factura = await prisma.factura.create({
    data: {
      numero: numeroFactura(Date.now() % 100000), // Temporal; mejorar con secuencia real en fase 2
      pacienteId: parsed.data.pacienteId,
      admisionId: parsed.data.admisionId,
      convenioId: parsed.data.convenioId,
      copago: parsed.data.copago,
      notas: parsed.data.notas,
      subtotal,
      total: subtotal,
      items: {
        create: parsed.data.items.map((i) => ({
          ...i,
          valorTotal: i.cantidad * i.valorUnitario,
        })),
      },
    },
    include: { items: true, paciente: true },
  });

  registrarAuditoria(req, "CREAR", "FACTURA", factura.id,
    `Factura ${factura.numero} por $${factura.total.toLocaleString("es-CO")} — ${nombreCompletoPaciente(factura.paciente)}`);

  res.status(201).json(factura);
});

// Emitir factura: cambia estado y genera el documento RIPS
facturacionRouter.post("/:id/emitir", requireRole("FACTURADOR", "ADMIN"), async (req, res) => {
  const nitIps = req.body?.nitIps || "901000000"; // NIT de la clínica (configurable)

  const factura = await prisma.factura.findUnique({
    where: { id: req.params.id },
    include: {
      paciente: true,
      convenio: true,
      items: true,
      admision: { include: { atenciones: { include: { profesional: true } } } },
    },
  });

  if (!factura) {
    res.status(404).json({ error: "Factura no encontrada" });
    return;
  }
  if (factura.estado !== "BORRADOR") {
    res.status(409).json({ error: "Solo se pueden emitir facturas en borrador" });
    return;
  }

  const ripsJson = generarRipsJson(factura, nitIps);

  const emitida = await prisma.$transaction(async (tx) => {
    const f = await tx.factura.update({
      where: { id: factura.id },
      data: { estado: "EMITIDA" },
      include: { items: true, paciente: true, rips: true },
    });
    await tx.ripsDocumento.upsert({
      where: { facturaId: factura.id },
      create: { facturaId: factura.id, numDocumentoIdObligado: nitIps, contenido: ripsJson },
      update: { contenido: ripsJson, generadoAt: new Date() },
    });
    return f;
  });

  registrarAuditoria(req, "EMITIR", "FACTURA", factura.id,
    `Emisión de ${factura.numero} + generación de RIPS`);

  res.json({ factura: emitida, rips: ripsJson });
});

// Descargar el JSON RIPS de una factura emitida: facturación y admin
facturacionRouter.get("/:id/rips", requireRole("FACTURADOR", "ADMIN"), async (req, res) => {
  const rips = await prisma.ripsDocumento.findUnique({
    where: { facturaId: req.params.id },
  });
  if (!rips) {
    res.status(404).json({ error: "Esta factura aún no tiene RIPS generado" });
    return;
  }
  res.setHeader("Content-Disposition", `attachment; filename=rips_${rips.id}.json`);
  res.json(rips.contenido);
});

// Anular factura
facturacionRouter.post("/:id/anular", requireRole("FACTURADOR", "ADMIN"), async (req, res) => {
  try {
    const factura = await prisma.factura.update({
      where: { id: req.params.id },
      data: { estado: "ANULADA" },
    });
    registrarAuditoria(req, "ANULAR", "FACTURA", factura.id, `Anulación de ${factura.numero}`);
    res.json(factura);
  } catch {
    res.status(404).json({ error: "Factura no encontrada" });
  }
});
