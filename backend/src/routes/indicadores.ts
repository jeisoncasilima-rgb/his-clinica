// ============================================================================
// Indicadores gerenciales (datos agregados para los dashboards) — solo admin
// ============================================================================
import { Router } from "express";
import { prisma } from "../lib/prisma";
import { authenticate, requireRole } from "../middleware/auth";

export const indicadoresRouter = Router();
indicadoresRouter.use(authenticate, requireRole("ADMIN"));

indicadoresRouter.get("/", async (_req, res) => {
  const hace90 = new Date(Date.now() - 90 * 86_400_000);
  const hace30 = new Date(Date.now() - 30 * 86_400_000);
  const hoy0 = new Date(); hoy0.setHours(0, 0, 0, 0);

  const [facturas, atenciones, camas, cuentas, citasHoy, atencionesHoy] = await Promise.all([
    prisma.factura.findMany({
      where: { estado: { in: ["EMITIDA", "PAGADA", "RADICADA"] }, fecha: { gte: hace90 } },
      select: { total: true, fecha: true, convenio: { select: { nombre: true } } },
    }),
    prisma.atencion.findMany({
      where: { fecha: { gte: hace30 } },
      select: { profesional: { select: { nombres: true, apellidos: true } } },
    }),
    prisma.cama.findMany({ select: { estado: true } }),
    prisma.cuentaCobro.findMany({
      where: { estado: { notIn: ["CERRADA"] } },
      select: { entidad: true, valorRadicado: true, valorAceptado: true, valorPagado: true, valorGlosado: true, estado: true },
    }),
    prisma.cita.count({ where: { fechaHora: { gte: hoy0 } } }),
    prisma.atencion.count({ where: { fecha: { gte: hoy0 } } }),
  ]);

  // Facturación por convenio
  const porConvenio = new Map<string, number>();
  for (const f of facturas) {
    const k = f.convenio?.nombre ?? "Particular";
    porConvenio.set(k, (porConvenio.get(k) ?? 0) + f.total);
  }

  // Productividad por médico (atenciones últimos 30 días)
  const porMedico = new Map<string, number>();
  for (const a of atenciones) {
    const k = `${a.profesional.nombres} ${a.profesional.apellidos}`;
    porMedico.set(k, (porMedico.get(k) ?? 0) + 1);
  }

  // Ocupación
  const ocupadas = camas.filter((c) => c.estado === "OCUPADA").length;

  // Cartera por EPS
  const cartera = new Map<string, { radicado: number; porCobrar: number; glosado: number }>();
  for (const c of cuentas) {
    const e = cartera.get(c.entidad) ?? { radicado: 0, porCobrar: 0, glosado: 0 };
    e.radicado += c.valorRadicado;
    e.glosado += c.valorGlosado;
    e.porCobrar += Math.max(0, c.valorRadicado - c.valorAceptado - c.valorPagado);
    cartera.set(c.entidad, e);
  }

  res.json({
    facturacionPorConvenio: Array.from(porConvenio, ([nombre, total]) => ({ nombre, total }))
      .sort((a, b) => b.total - a.total),
    productividadPorMedico: Array.from(porMedico, ([medico, atencionesCount]) => ({ medico, atenciones: atencionesCount }))
      .sort((a, b) => b.atenciones - a.atenciones),
    ocupacion: { total: camas.length, ocupadas, porcentaje: camas.length ? Math.round((ocupadas / camas.length) * 100) : 0 },
    carteraPorEntidad: Array.from(cartera, ([entidad, v]) => ({ entidad, ...v }))
      .sort((a, b) => b.porCobrar - a.porCobrar),
    hoy: { citas: citasHoy, atenciones: atencionesHoy },
  });
});
