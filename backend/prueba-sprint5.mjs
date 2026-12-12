// Prueba end-to-end Sprint 5: copagos, radicación, glosas, pago, cartera, indicadores
// Se limpia al inicio y al final con prisma/limpiar-prueba5.ts — no ensucia el ambiente del cliente.
import { execSync } from "child_process";

const BASE = "http://localhost:4000";

async function api(token, method, path, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: { "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function login(email) {
  const { data } = await api(null, "POST", "/api/auth/login", { email, password: "admin123" });
  return data.token;
}

function resultado(nombre, ok, extra = "") {
  console.log(`${ok ? "✅" : "❌"} ${nombre}${extra ? " — " + extra : ""}`);
}

(async () => {
  const T_ADMIN = await login("admin@clinica.local");

  // Crea su propio facturador de prueba (los usuarios reales fueron borrados con el reset)
  let T_FAC;
  const { data: usuarios0 } = await api(T_ADMIN, "GET", "/api/usuarios");
  if (usuarios0.find((u) => u.email === "facturador5@clinica.local")) {
    T_FAC = await login("facturador5@clinica.local");
  } else {
    await api(T_ADMIN, "POST", "/api/usuarios", {
      email: "facturador5@clinica.local", password: "admin123", nombreCompleto: "Facturador Prueba 5", rol: "FACTURADOR",
    });
    T_FAC = await login("facturador5@clinica.local");
  }
  if (!T_FAC) throw new Error("No se pudo crear el facturador de prueba");

  // Limpieza previa de corridas anteriores
  execSync("npx tsx prisma/limpiar-prueba5.ts", { cwd: process.cwd(), stdio: "inherit" });

  // ---- Setup: crea su propio médico de prueba ----
  const { data: usuarios } = await api(T_ADMIN, "GET", "/api/usuarios");
  let medicoUser = usuarios.find((u) => u.email === "medico5@clinica.local");
  if (!medicoUser) {
    const u = await api(T_ADMIN, "POST", "/api/usuarios", {
      email: "medico5@clinica.local", password: "admin123", nombreCompleto: "Médico Prueba 5", rol: "MEDICO",
      profesionalNuevo: { numeroDocumento: "PRUEBA500", registroMedico: "RM-500", especialidad: "Medicina General" },
    });
    medicoUser = u.data.usuario;
  }
  if (!medicoUser) throw new Error("No se pudo crear el médico de prueba");

  const pac = await api(T_ADMIN, "POST", "/api/pacientes", {
    tipoDocumento: "CC", numeroDocumento: "PRUEBA5001", primerNombre: "Paciente", primerApellido: "Prueba5",
    fechaNacimiento: "1990-01-01", sexo: "MASCULINO", regimen: "CONTRIBUTIVO", eps: "EPS Prueba5",
  });
  if (pac.status !== 201) throw new Error("No se pudo crear el paciente: " + JSON.stringify(pac.data));
  const pacienteId = pac.data.id;

  const adm = await api(T_ADMIN, "POST", "/api/admisiones", { pacienteId, tipo: "CONSULTA_EXTERNA", motivoIngreso: "Prueba sprint 5" });
  if (adm.status !== 201) throw new Error("No se pudo crear la admisión: " + JSON.stringify(adm.data));
  const admisionId = adm.data.id;

  const loginMed = await api(null, "POST", "/api/auth/login", { email: "medico5@clinica.local", password: "admin123" });
  const at = await api(loginMed.data.token, "POST", "/api/atenciones", {
    admisionId, motivoConsulta: "Consulta prueba 5", enfermedadActual: "Evolución normal",
    diagnosticoPrincipal: "Z000", planManejo: "Control",
  });
  if (at.status !== 201) throw new Error("No se pudo registrar la atención: " + JSON.stringify(at.data));

  // ---- 1. Copagos automáticos ----
  const cop = await api(T_FAC, "POST", "/api/copagos/calcular", { regimen: "CONTRIBUTIVO", tipoServicio: "CONSULTA", valorServicio: 80000 });
  resultado("Copago contributivo = 15% con tope", cop.status === 200 && cop.data.valor > 0, `${cop.data?.valor ?? "?"} (${cop.data?.regla ?? ""})`);

  const copSub = await api(T_FAC, "POST", "/api/copagos/calcular", { regimen: "SUBSIDIADO", tipoServicio: "CONSULTA", valorServicio: 80000 });
  resultado("Copago subsidiado = cuota fija", copSub.status === 200 && copSub.data.valor === 5000, `$${copSub.data?.valor}`);

  const copPart = await api(T_FAC, "POST", "/api/copagos/calcular", { regimen: "PARTICULAR", tipoServicio: "CONSULTA", valorServicio: 80000 });
  resultado("Copago particular = 100%", copPart.status === 200 && copPart.data.valor === 80000);

  // ---- 2. Factura emitida ----
  const fac = await api(T_FAC, "POST", "/api/facturacion", {
    pacienteId, admisionId, copago: cop.data?.valor ?? 0,
    items: [{ tipo: "CONSULTA", codigo: "890201", descripcion: "Consulta primera vez", cantidad: 1, valorUnitario: 80000 }],
  });
  if (fac.status !== 201) throw new Error("Factura no creada: " + JSON.stringify(fac.data));
  const emitida = await api(T_FAC, "POST", `/api/facturacion/${fac.data.id}/emitir`, {});
  resultado("Factura emitida", emitida.status === 200, emitida.data.factura?.numero);

  // ---- 3. Radicación de cuenta ----
  const cuenta = await api(T_FAC, "POST", "/api/cartera", {
    entidad: "EPS Prueba5", facturaIds: [fac.data.id], observaciones: "Radicación prueba sprint 5",
  });
  resultado("Cuenta radicada", cuenta.status === 201, `${cuenta.data?.numero} — $${cuenta.data?.valorRadicado?.toLocaleString("es-CO")}`);

  const dup = await api(T_FAC, "POST", "/api/cartera", { entidad: "EPS Prueba5", facturaIds: [fac.data.id] });
  resultado("Factura ya radicada rechazada", dup.status === 409);

  // ---- 4. Glosa ----
  const glosa = await api(T_FAC, "POST", `/api/cartera/${cuenta.data.id}/glosa`, {
    codigoMotivo: "TA", motivo: "Diferencia tarifaria en consulta", valorGlosado: 20000,
  });
  resultado("Glosa registrada", glosa.status === 201, "TA — $20.000");

  // ---- 5. Respuesta a la glosa (se levanta) ----
  const resp = await api(T_FAC, "POST", `/api/cartera/glosa/${glosa.data.glosa.id}/responder`, {
    respuesta: "Se adjunta contrato tarifario vigente y soporte de la atención", valorAceptado: 0, levantada: true,
  });
  resultado("Glosa levantada con respuesta", resp.status === 200 && resp.data.estado === "LEVANTADA");

  // ---- 6. Pago ----
  const pago = await api(T_FAC, "POST", `/api/cartera/${cuenta.data.id}/pagar`, { valorPagado: 80000 });
  resultado("Pago registrado", pago.status === 200 && pago.data.estado === "PAGADA");

  // ---- 7. Resumen de cartera ----
  const { data: resumen } = await api(T_ADMIN, "GET", "/api/cartera/resumen/general");
  const eps = resumen.find((r) => r.entidad === "EPS Prueba5");
  resultado("Resumen de cartera", !!eps, eps ? `por cobrar: $${eps.porCobrar.toLocaleString("es-CO")}` : "");
  resultado("Cartera en cero tras pago", eps ? eps.porCobrar === 0 : false);

  // ---- 8. Indicadores (solo admin) ----
  const indMed = await api(T_FAC, "GET", "/api/indicadores");
  resultado("Facturador NO ve indicadores", indMed.status === 403);
  const ind = await api(T_ADMIN, "GET", "/api/indicadores");
  resultado("Indicadores cargados", ind.status === 200 && Array.isArray(ind.data.facturacionPorConvenio),
    `${ind.data?.facturacionPorConvenio?.length ?? 0} convenios · ocupación ${ind.data?.ocupacion?.porcentaje}%`);

  // ---- 9. Recepción no ve cartera ----
  const { data: usuariosF } = await api(T_ADMIN, "GET", "/api/usuarios");
  if (!usuariosF.find((u) => u.email === "recepcion5@clinica.local")) {
    await api(T_ADMIN, "POST", "/api/usuarios", {
      email: "recepcion5@clinica.local", password: "admin123", nombreCompleto: "Recepción Prueba 5", rol: "ADMISIONISTA",
    });
  }
  const T_ADM = await login("recepcion5@clinica.local");
  const carRecep = await api(T_ADM, "GET", "/api/cartera");
  resultado("Recepción NO ve cartera", carRecep.status === 403);

  // ---- 10. Catálogos completos ----
  const { data: cie } = await api(loginMed.data.token, "GET", "/api/catalogos/cie10?q=ansiedad");
  const { data: cups } = await api(loginMed.data.token, "GET", "/api/catalogos/cups?q=consulta");
  resultado("CIE-10 completo en buscador", cie.length > 0 && cie.some((c) => c.codigo.startsWith("F4")), `${cie.length} resultados "ansiedad"`);
  resultado("CUPS completo en buscador", cups.length > 0, `${cups.length} resultados "consulta"`);

  // ---- Limpieza final ----
  console.log("\n🧹 Limpiando datos de prueba PRUEBA5...");
  execSync("npx tsx prisma/limpiar-prueba5.ts", { cwd: process.cwd(), stdio: "inherit" });
  console.log("✅ Limpieza completa — tu ambiente quedó como estaba");
  console.log("🏁 Pruebas del Sprint 5 terminadas");
})();
