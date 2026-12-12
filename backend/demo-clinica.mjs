// ============================================================================
// DEMO COMPLETA DEL FLUJO CLÍNICO — se ejecuta de punta a punta y narra cada
// paso para que el cliente entienda qué hace cada módulo del sistema.
//
//   PASO 0  Admin: convenios y usuarios
//   PASO 1  Recepción: crea el paciente            (módulo Pacientes)
//   PASO 2  Recepción: programa la cita            (módulo Agenda)
//   PASO 3  Médico: atiende desde su agenda        (módulo Agenda → Admisiones)
//   PASO 4  Médico: historia clínica + escalas + consentimiento (módulo Atención)
//   PASO 5  Facturación: factura + copago + RIPS   (módulo Facturación)
//   PASO 6  Facturación: radica la cuenta          (módulo Cartera)
//   PASO 7  Verificación final                     (módulo Auditoría)
//
// USO:  node demo-clinica.mjs
// ============================================================================
import { execSync } from "child_process";

const BASE = "http://localhost:4000";
const PASS = "Clinica2026*";

async function api(token, method, path, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: { "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function login(email, password = PASS) {
  const { data } = await api(null, "POST", "/api/auth/login", { email, password });
  return data.token;
}

function paso(n, titulo, detalle) {
  console.log(`\n${"=".repeat(70)}\n📌 PASO ${n}: ${titulo}\n   ${detalle}\n${"=".repeat(70)}`);
}

(async () => {
  // ================= PASO 0: CONFIGURACIÓN (ADMIN) =================
  paso(0, "Configuración (Administrador)", "Convenios, tarifas y creación de usuarios con sus permisos");

  const T_ADMIN = await login("admin@clinica.local", "admin123");
  if (!T_ADMIN) throw new Error("No se pudo iniciar sesión como admin");

  // --- Convenios: la clínica solo maneja EPS Sanitas y Particular ---
  const { data: convenios } = await api(T_ADMIN, "GET", "/api/catalogos/convenios");
  const soat = convenios.find((c) => c.nombre === "SOAT");
  if (soat) {
    const del = await api(T_ADMIN, "DELETE", `/api/catalogos/convenios/${soat.id}`);
    console.log(`  🗑️  Convenio SOAT eliminado (${del.status})`);
  }
  let sanitas = convenios.find((c) => c.nombre === "EPS Sanitas");
  if (!sanitas) {
    sanitas = (await api(T_ADMIN, "POST", "/api/catalogos/convenios", {
      nombre: "EPS Sanitas", entidad: "EPS Sanitas", manual: "PROPIO", porcentaje: 100,
    })).data;
    console.log(`  ✓ Convenio "EPS Sanitas" creado`);
    // Tarifas del convenio (códigos CUPS reales del catálogo oficial)
    const tarifas = [
      { codigoCups: "890201", descripcion: "Consulta primera vez medicina general", precioBase: 80000 },
      { codigoCups: "890301", descripcion: "Consulta de control medicina general", precioBase: 60000 },
      { codigoCups: "890208", descripcion: "Consulta primera vez psicología", precioBase: 90000 },
      { codigoCups: "890308", descripcion: "Consulta control psicología", precioBase: 70000 },
      { codigoCups: "890203", descripcion: "Consulta primera vez psiquiatría", precioBase: 120000 },
      { codigoCups: "902210", descripcion: "Hemograma", precioBase: 35000 },
    ];
    for (const t of tarifas) {
      await api(T_ADMIN, "POST", "/api/catalogos/tarifas", { convenioId: sanitas.id, ...t });
    }
    console.log(`  ✓ ${tarifas.length} tarifas cargadas para EPS Sanitas`);
  } else {
    console.log("  ✓ Convenio EPS Sanitas ya existe");
  }

  // --- Usuarios del personal ---
  async function crearUsuarioSiNo(email, nombre, rol, profesionalNuevo) {
    const { data: usuarios } = await api(T_ADMIN, "GET", "/api/usuarios");
    const existe = usuarios.find((u) => u.email === email);
    if (existe) {
      console.log(`  ✓ Usuario ya existe: ${email} (${existe.rol})`);
      return existe;
    }
    const r = await api(T_ADMIN, "POST", "/api/usuarios", {
      email, password: PASS, nombreCompleto: nombre, rol, profesionalNuevo,
    });
    if (r.status !== 201) throw new Error(`No se pudo crear ${email}: ${JSON.stringify(r.data)}`);
    console.log(`  ✓ Usuario creado: ${nombre} <${email}> — rol ${rol}`);
    return r.data.usuario;
  }

  await crearUsuarioSiNo("recepcion@clinica.local", "Angie Recepción", "ADMISIONISTA");
  const medico = await crearUsuarioSiNo("psiquiatra@clinica.local", "Camila Restrepo Ruiz", "MEDICO", {
    numeroDocumento: "1088123456", registroMedico: "RM-PSQ-4410", especialidad: "Psiquiatría",
  });
  await crearUsuarioSiNo("facturacion@clinica.local", "Laura Facturación", "FACTURADOR");

  // Sesiones de cada rol
  const T_REC = await login("recepcion@clinica.local");
  const T_MED = await login("psiquiatra@clinica.local");
  const T_FAC = await login("facturacion@clinica.local");
  if (!T_REC || !T_MED || !T_FAC) throw new Error("No se pudieron iniciar las sesiones de los roles");

  // ================= PASO 1: PACIENTES (RECEPCIÓN) =================
  paso(1, "Recepción registra al paciente", "Módulo Pacientes — datos completos: documento, régimen, EPS, acudiente, alergias");

  const paciente = (await api(T_REC, "POST", "/api/pacientes", {
    tipoDocumento: "CC", numeroDocumento: "1090123456",
    primerNombre: "Valentina", segundoNombre: "Salazar",
    primerApellido: "Morales", segundoApellido: "Ospina",
    fechaNacimiento: "1996-04-18", sexo: "FEMENINO",
    telefono: "3014567890", direccion: "Cra 15 #23-45", ciudad: "Villavicencio",
    regimen: "CONTRIBUTIVO", eps: "EPS Sanitas",
    ocupacion: "Estudiante de posgrado", etnia: "Mestizo",
    acudienteNombre: "Ricardo Morales", acudienteTelefono: "3009876543", acudienteParentesco: "Padre",
  }));
  if (paciente.status !== 201) throw new Error("Paciente no creado: " + JSON.stringify(paciente.data));
  console.log(`  ✓ Paciente registrado: Valentina Salazar (CC 1090123456) — Contributiva, EPS Sanitas`);

  // ================= PASO 2: AGENDA (RECEPCIÓN) =================
  paso(2, "Recepción programa la cita", "Módulo Agenda — cita de primera vez por psicología con la psiquiatra");

  const mañana = new Date(Date.now() + 86_400_000);
  const fechaISO = `${mañana.getFullYear()}-${String(mañana.getMonth() + 1).padStart(2, "0")}-${String(mañana.getDate()).padStart(2, "0")}`;
  const cita = await api(T_REC, "POST", "/api/citas", {
    pacienteId: paciente.data.id,
    profesionalId: medico.profesionalId,
    fechaHora: new Date(`${fechaISO}T10:00:00`).toISOString(),
    motivo: "Valoración de primera vez por salud mental",
  });
  if (cita.status !== 201) throw new Error("Cita no creada: " + JSON.stringify(cita.data));
  console.log(`  ✓ Cita programada: ${fechaISO} 10:00 a.m. con Dra. Camila Restrepo (Psiquiatría)`);

  // ================= PASO 3: ATENDER DESDE LA AGENDA (MÉDICO) =================
  paso(3, "Médico atiende desde su agenda", "Al pulsar '🩺 Atender': el sistema crea la admisión automáticamente y abre la historia clínica");

  const admision = await api(T_MED, "POST", "/api/admisiones", {
    pacienteId: paciente.data.id,
    tipo: "CONSULTA_EXTERNA",
    viaIngreso: "Cita programada",
    motivoIngreso: cita.data.motivo,
  });
  if (admision.status !== 201) throw new Error("Admisión no creada: " + JSON.stringify(admision.data));
  await api(T_MED, "PATCH", `/api/citas/${cita.data.id}/estado`, { estado: "ATENDIDA" });
  console.log(`  ✓ Admisión #${admision.data.consecutivo} creada (CONSULTA EXTERNA)`);
  console.log(`  ✓ Cita marcada como ATENDIDA — el médico ya está dentro de la historia clínica`);

  // ================= PASO 4: HISTORIA CLÍNICA (MÉDICO) =================
  paso(4, "Médico registra la atención", "Pestañas: Evolución médica (Dx CIE-10) + Escala PHQ-9 + Consentimiento informado");

  // 4a. Evolución médica
  const atencion = await api(T_MED, "POST", "/api/atenciones", {
    admisionId: admision.data.id,
    motivoConsulta: "Refiere tristeza persistente, insomnio y pérdida de interés desde hace 2 meses",
    enfermedadActual: "Paciente de 29 años con síntomas depresivos de 2 meses de evolución: ánimo deprimido la mayor parte del día, insomnio de conciliación, anhedonia. Niega ideación suicida activa. Sin consumo de sustancias.",
    antecedentes: "Sin antecedentes patológicos. Familiar materno con depresión.",
    tensionSistolica: 118, tensionDiastolica: 76, frecuenciaCardiaca: 78, temperatura: 36.5, saturacionO2: 98,
    diagnosticoPrincipal: "F329",
    planManejo: "Iniciar psicoterapia semanal. Control por psiquiatría en 15 días. Educación sobre higiene del sueño.",
    recomendaciones: "Ejercicio regular, evitar alcohol. Acudir a urgencias si aparecen ideaciones suicidas.",
  });
  if (atencion.status !== 201) throw new Error("Atención no creada: " + JSON.stringify(atencion.data));
  console.log(`  ✓ Evolución médica guardada — Dx principal F329 (Episodio depresivo, no especificado)`);

  // 4b. Escala PHQ-9 (9 preguntas, respuestas 0-3)
  const escala = await api(T_MED, "POST", "/api/escalas/aplicar", {
    admisionId: admision.data.id,
    codigoEscala: "PHQ9",
    respuestas: { 1: 2, 2: 2, 3: 2, 4: 1, 5: 1, 6: 1, 7: 1, 8: 0, 9: 0 },
  });
  if (escala.status !== 201) throw new Error("Escala no aplicada: " + JSON.stringify(escala.data));
  console.log(`  ✓ Escala PHQ-9 aplicada: ${escala.data.puntaje} puntos — ${escala.data.interpretacion}`);

  // 4c. Consentimiento informado de salud mental
  const { data: plantillas } = await api(T_MED, "GET", "/api/consentimientos/plantillas");
  const plantillaSM = plantillas.find((p) => p.nombre.includes("salud mental"));
  const consen = await api(T_MED, "POST", "/api/consentimientos/firmar", {
    pacienteId: paciente.data.id,
    admisionId: admision.data.id,
    plantillaId: plantillaSM.id,
    acepta: true,
    testigoNombre: "Enf. Carolina Torres",
  });
  if (consen.status !== 201) throw new Error("Consentimiento no firmado: " + JSON.stringify(consen.data));
  console.log(`  ✓ Consentimiento informado de salud mental aceptado y registrado (con testigo)`);

  // ================= PASO 5: FACTURACIÓN + RIPS (FACTURACIÓN) =================
  paso(5, "Facturación emite la factura y genera el RIPS", "Módulo Facturación — tarifa del convenio, copago automático y emisión con RIPS JSON");

  // Tarifa del convenio Sanitas para consulta psiquiátrica primera vez
  const { data: sanitasNuevo } = await api(T_FAC, "GET", "/api/catalogos/convenios");
  const convSanitas = sanitasNuevo.find((c) => c.nombre === "EPS Sanitas");
  const tarifa = convSanitas.tarifas.find((t) => t.codigoCups === "890203");

  const copago = await api(T_FAC, "POST", "/api/copagos/calcular", {
    regimen: "CONTRIBUTIVO", tipoServicio: "CONSULTA", valorServicio: tarifa.precioBase,
  });
  console.log(`  ✓ Tarifa convenio Sanitas: 890203 — $${tarifa.precioBase.toLocaleString("es-CO")}`);
  console.log(`  ✓ Copago calculado: $${copago.data.valor.toLocaleString("es-CO")} — ${copago.data.regla}`);

  const factura = await api(T_FAC, "POST", "/api/facturacion", {
    pacienteId: paciente.data.id,
    admisionId: admision.data.id,
    convenioId: convSanitas.id,
    copago: copago.data.valor,
    items: [{
      tipo: "CONSULTA", codigo: "890203",
      descripcion: "Consulta de primera vez por psiquiatría",
      cantidad: 1, valorUnitario: tarifa.precioBase,
    }],
  });
  if (factura.status !== 201) throw new Error("Factura no creada: " + JSON.stringify(factura.data));
  console.log(`  ✓ Factura ${factura.data.numero} en borrador — total $${factura.data.total.toLocaleString("es-CO")}`);

  const emitida = await api(T_FAC, "POST", `/api/facturacion/${factura.data.id}/emitir`, {});
  if (emitida.status !== 200) throw new Error("No se pudo emitir: " + JSON.stringify(emitida.data));
  console.log(`  ✓ FACTURA EMITIDA ${emitida.data.factura.numero} — RIPS JSON generado automáticamente:`);
  console.log(`     → Diagnóstico: ${emitida.data.rips.usuarios[0].servicios.consultas[0].codDiagnosticoPrincipal}`);
  console.log(`     → CUPS: ${emitida.data.rips.usuarios[0].servicios.consultas[0].codConsulta}`);
  console.log(`     → Copago registrado en el RIPS: $${emitida.data.rips.usuarios[0].servicios.consultas[0].valorPagoModerador.toLocaleString("es-CO")}`);

  // ================= PASO 6: CARTERA (FACTURACIÓN) =================
  paso(6, "Facturación radica la cuenta en la EPS", "Módulo Cartera — la factura queda en espera de pago por EPS Sanitas");

  const cuenta = await api(T_FAC, "POST", "/api/cartera", {
    entidad: "EPS Sanitas",
    facturaIds: [factura.data.id],
    observaciones: "Radicación única de la consulta de psiquiatría",
  });
  if (cuenta.status !== 201) throw new Error("No se pudo radicarse: " + JSON.stringify(cuenta.data));
  console.log(`  ✓ Cuenta ${cuenta.data.numero} radicada a EPS Sanitas — $${cuenta.data.valorRadicado.toLocaleString("es-CO")}`);
  console.log(`  → Estado: RADICADA. Cuando la EPS pague o glose, se registra en este mismo módulo.`);

  // ================= PASO 7: VERIFICACIÓN (AUDITORÍA) =================
  paso(7, "Verificación final", "Módulo Auditoría — todo el proceso quedó registrado con usuario, fecha y acción");

  const { data: logs } = await api(T_ADMIN, "GET", "/api/auditoria?limite=12");
  console.log("  Últimos eventos del sistema:");
  logs.slice(0, 10).forEach((l) => {
    console.log(`   • [${l.accion}] ${l.usuarioNombre} — ${l.detalle ?? l.entidad}`);
  });

  console.log(`\n${"=".repeat(70)}`);
  console.log("🏁 DEMO COMPLETA — flujo terminado de punta a punta");
  console.log(`
👤 CREDENCIALES PARA REVISAR EN LA APLICACIÓN (contraseña: ${PASS}):
   • admin@clinica.local        → ADMIN (password: admin123)
   • recepcion@clinica.local    → Recepción: pacientes, agenda, admisiones
   • psiquiatra@clinica.local   → Médico: su agenda + historia clínica
   • facturacion@clinica.local  → Facturación y Cartera

👀 DÓNDE MIRAR CADA PASO:
   1. Recepción → Pacientes: verá a Valentina Salazar en la lista
   2. Recepción/Médico → Agenda del ${fechaISO}: la cita ATENDIDA
   3. Médico → Admisiones → 📝 Atención: evolución, PHQ-9, consentimiento
   4. Facturación → Facturación: factura emitida + descarga del RIPS
   5. Facturación → Cartera: cuenta ${cuenta.data.numero} radicada
   6. Admin → Auditoría: todo el rastro del proceso
`);
})();
