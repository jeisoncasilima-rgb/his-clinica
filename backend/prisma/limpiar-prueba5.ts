// Limpia los datos de prueba PRUEBA5 (se usa al inicio y al final del test del sprint 5)
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  // Paciente(s) de prueba por documento
  const pacientes = await prisma.paciente.findMany({ where: { numeroDocumento: { startsWith: "PRUEBA5001" } }, select: { id: true } });

  for (const { id } of pacientes) {
    const admisiones = await prisma.admision.findMany({ where: { pacienteId: id }, select: { id: true } });
    for (const a of admisiones) {
      const atenciones = await prisma.atencion.findMany({ where: { admisionId: a.id }, select: { id: true } });
      for (const at of atenciones) {
        await prisma.formula.deleteMany({ where: { atencionId: at.id } });
        await prisma.atencion.delete({ where: { id: at.id } }).catch(() => {});
      }
      await prisma.notaProfesional.deleteMany({ where: { admisionId: a.id } });
      await prisma.escalaAplicada.deleteMany({ where: { admisionId: a.id } });
      await prisma.admision.delete({ where: { id: a.id } }).catch(() => {});
    }
    const facturas = await prisma.factura.findMany({ where: { pacienteId: id }, select: { id: true } });
    for (const f of facturas) {
      await prisma.ripsDocumento.deleteMany({ where: { facturaId: f.id } });
      await prisma.factura.delete({ where: { id: f.id } }).catch(() => {});
    }
    const cuentas = await prisma.cuentaCobro.findMany({ where: { entidad: "EPS Prueba5" }, select: { id: true } });
    for (const c of cuentas) {
      await prisma.glosa.deleteMany({ where: { cuentaId: c.id } });
      await prisma.cuentaCobro.delete({ where: { id: c.id } }).catch(() => {});
    }
    await prisma.consentimientoFirmado.deleteMany({ where: { pacienteId: id } });
    await prisma.referencia.deleteMany({ where: { pacienteId: id } });
    await prisma.paciente.delete({ where: { id } }).catch(() => {});
  }

  // Usuarios de prueba
  await prisma.usuario.delete({ where: { email: "medico5@clinica.local" } }).catch(() => {});
  await prisma.usuario.delete({ where: { email: "facturador5@clinica.local" } }).catch(() => {});
  await prisma.usuario.delete({ where: { email: "recepcion5@clinica.local" } }).catch(() => {});
  await prisma.profesional.deleteMany({ where: { numeroDocumento: "PRUEBA500" } });

  // Logs de auditoría generados por las pruebas
  await prisma.auditoriaLog.deleteMany({
    where: {
      OR: [
        { detalle: { contains: "Prueba5" } },
        { detalle: { contains: "PRUEBA5" } },
        { detalle: { contains: "prueba 5" } },
        { detalle: { contains: "sprint 5" } },
        { detalle: { contains: "EPS Prueba5" } },
      ],
    },
  });

  console.log("✅ Limpieza PRUEBA5 completa");
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
