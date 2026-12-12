// ============================================================================
// Datos semilla del MVP: usuarios, profesional, camas, convenios, tarifas
// y catálogos básicos CIE-10 / CUPS (subconjunto ampliable)
// ============================================================================
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const CIE10_SEMILLA: [string, string][] = [
  ["A90", "Dengue [dengue clásico]"],
  ["A91", "Fiebre del dengue hemorrágico"],
  ["E119", "Diabetes mellitus no insulinodependiente, sin complicaciones"],
  ["E785", "Hiperlipidemia, no especificada"],
  ["I10", "Hipertensión esencial (primaria)"],
  ["I259", "Cardiopatía isquémica crónica, no especificada"],
  ["J069", "Infección aguda de las vías respiratorias superiores, no especificada"],
  ["J209", "Bronquitis aguda, no especificada"],
  ["J459", "Asma, no especificada"],
  ["K219", "Enfermedad de reflujo gastroesofágico sin esofagitis"],
  ["K297", "Gastritis, no especificada"],
  ["K529", "Gastroenteritis y colitis no infecciosas, no especificadas"],
  ["M545", "Lumbago no especificado"],
  ["N390", "Infección de vías urinarias, sitio no especificado"],
  ["O80", "Parto único espontáneo"],
  ["R51", "Cefalea"],
  ["R060", "Disnea"],
  ["Z349", "Supervisión de embarazo normal, no especificado"],
  ["Z000", "Examen médico general"],
  ["Z714", "Consulta para supervisión y control del consumo de alcohol"],
  ["F419", "Trastorno de ansiedad, no especificado"],
  ["F329", "Episodio depresivo, no especificado"],
  ["B349", "Infección viral, no especificada"],
  ["J039", "Amigdalitis aguda, no especificada"],
  ["H669", "Otitis media, no especificada"],
];

const CUPS_SEMILLA: [string, string, string][] = [
  ["890201", "Consulta de primera vez por medicina general", "CONSULTA"],
  ["890301", "Consulta de control o seguimiento por medicina general", "CONSULTA"],
  ["890202", "Consulta de primera vez por pediatría", "CONSULTA"],
  ["890203", "Consulta de primera vez por ginecología", "CONSULTA"],
  ["890204", "Consulta de primera vez por medicina interna", "CONSULTA"],
  ["890205", "Consulta de primera vez por ortopedia", "CONSULTA"],
  ["890701", "Interconsulta por medicina general", "CONSULTA"],
  ["902210", "Hemograma manual (hematología completa)", "LABORATORIO"],
  ["903810", "Glicemia básica o sérica", "LABORATORIO"],
  ["903867", "Uroanálisis (parcial de orina)", "LABORATORIO"],
  ["906902", "Perfil lipídico", "LABORATORIO"],
  ["871001", "Radiografía de tórax", "IMAGENOLOGIA"],
  ["879111", "Ecografía abdominal general", "IMAGENOLOGIA"],
  ["881101", "Electrocardiograma (EKG)", "PROCEDIMIENTO"],
  ["940801", "Curación simple", "PROCEDIMIENTO"],
  ["941101", "Inyectología intramuscular", "PROCEDIMIENTO"],
  ["931503", "Nebulización", "PROCEDIMIENTO"],
];

async function main() {
  console.log("🌱 Sembrando datos iniciales...");

  // ---- Catálogos ----
  for (const [codigo, descripcion] of CIE10_SEMILLA) {
    await prisma.cie10.upsert({
      where: { codigo },
      update: { descripcion },
      create: { codigo, descripcion },
    });
  }
  console.log(`  ✓ ${CIE10_SEMILLA.length} códigos CIE-10`);

  for (const [codigo, descripcion, categoria] of CUPS_SEMILLA) {
    await prisma.cups.upsert({
      where: { codigo },
      update: { descripcion, categoria },
      create: { codigo, descripcion, categoria },
    });
  }
  console.log(`  ✓ ${CUPS_SEMILLA.length} códigos CUPS`);

  // ---- Profesional demo + usuario médico ----
  const profesional = await prisma.profesional.upsert({
    where: { numeroDocumento: "12345678" },
    update: {},
    create: {
      numeroDocumento: "12345678",
      nombres: "María Fernanda",
      apellidos: "Gómez Ríos",
      registroMedico: "RM-54321",
      especialidad: "Medicina General",
    },
  });

  const passwordHash = await bcrypt.hash("admin123", 10);

  await prisma.usuario.upsert({
    where: { email: "admin@clinica.local" },
    update: {},
    create: {
      email: "admin@clinica.local",
      passwordHash,
      nombreCompleto: "Administrador del Sistema",
      rol: "ADMIN",
    },
  });

  await prisma.usuario.upsert({
    where: { email: "medico@clinica.local" },
    update: {},
    create: {
      email: "medico@clinica.local",
      passwordHash,
      nombreCompleto: "Dra. María Fernanda Gómez",
      rol: "MEDICO",
      profesionalId: profesional.id,
    },
  });

  await prisma.usuario.upsert({
    where: { email: "admisiones@clinica.local" },
    update: {},
    create: {
      email: "admisiones@clinica.local",
      passwordHash,
      nombreCompleto: "Carlos Admisiones",
      rol: "ADMISIONISTA",
    },
  });

  await prisma.usuario.upsert({
    where: { email: "facturacion@clinica.local" },
    update: {},
    create: {
      email: "facturacion@clinica.local",
      passwordHash,
      nombreCompleto: "Laura Facturación",
      rol: "FACTURADOR",
    },
  });
  console.log("  ✓ Usuarios (password: admin123)");

  // ---- Camas de hospitalización ----
  for (const hab of ["201", "202", "301", "302"]) {
    for (const letra of ["A", "B"]) {
      const numero = `${hab}-${letra}`;
      const existe = await prisma.cama.findFirst({ where: { habitacion: hab, numero } });
      if (!existe) {
        await prisma.cama.create({ data: { habitacion: hab, numero } });
      }
    }
  }
  console.log("  ✓ 8 camas (habitaciones 201, 202, 301, 302)");

  // ---- Convenios y tarifas ----
  const convenioParticular = await prisma.convenio.create({
    data: {
      nombre: "Particular",
      entidad: "Pago directo del paciente",
      manual: "PROPIO",
      porcentaje: 100,
      tarifas: {
        create: [
          { codigoCups: "890201", descripcion: "Consulta primera vez medicina general", precioBase: 80000 },
          { codigoCups: "890301", descripcion: "Consulta de control medicina general", precioBase: 60000 },
          { codigoCups: "902210", descripcion: "Hemograma", precioBase: 35000 },
          { codigoCups: "903810", descripcion: "Glicemia", precioBase: 15000 },
        ],
      },
    },
  });

  await prisma.convenio.create({
    data: {
      nombre: "SOAT",
      entidad: "Aseguradora SOAT",
      manual: "SOAT",
      porcentaje: 100,
    },
  });
  console.log("  ✓ Convenios y tarifas base");

  // ---- Pacientes demo ----
  await prisma.paciente.upsert({
    where: { numeroDocumento: "10203040" },
    update: {},
    create: {
      tipoDocumento: "CC",
      numeroDocumento: "10203040",
      primerNombre: "Juan Carlos",
      primerApellido: "Pérez",
      segundoApellido: "López",
      fechaNacimiento: new Date("1985-06-15"),
      sexo: "MASCULINO",
      telefono: "3001234567",
      regimen: "CONTRIBUTIVO",
      eps: "EPS Demo",
      ciudad: "Villavicencio",
    },
  });

  await prisma.paciente.upsert({
    where: { numeroDocumento: "50607080" },
    update: {},
    create: {
      tipoDocumento: "CC",
      numeroDocumento: "50607080",
      primerNombre: "Ana María",
      primerApellido: "Rodríguez",
      fechaNacimiento: new Date("1992-03-22"),
      sexo: "FEMENINO",
      telefono: "3109876543",
      regimen: "PARTICULAR",
      alergias: "Penicilina",
      ciudad: "Villavicencio",
    },
  });
  console.log("  ✓ Pacientes demo");

  console.log("\n✅ Seed completo. Usuarios disponibles (password: admin123):");
  console.log("   - admin@clinica.local (ADMIN)");
  console.log("   - medico@clinica.local (MEDICO)");
  console.log("   - admisiones@clinica.local (ADMISIONISTA)");
  console.log("   - facturacion@clinica.local (FACTURADOR)");
  console.log(`\n   Convenio particular creado: ${convenioParticular.id}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
