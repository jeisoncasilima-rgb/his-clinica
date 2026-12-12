// Prueba end-to-end del Sprint 4 (PDF/impresión HC, firmas, signos vitales, referencias)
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
  const T_MED = await login("medico@clinica.local");

  // 1. Firmar el profesional (como admin)
  const { data: pros } = await api(T_ADMIN, "GET", "/api/profesionales");
  const firma = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAZzSIGNATURA==";
  const firmado = await api(T_ADMIN, "PATCH", `/api/profesionales/${pros[0].id}/firma`, { firmaBase64: firma });
  resultado("Firma del profesional guardada", firmado.status === 200);

  // 1b. Rechazo de firma inválida
  const firmaMal = await api(T_ADMIN, "PATCH", `/api/profesionales/${pros[0].id}/firma`, { firmaBase64: "texto-no-imagen" });
  resultado("Firma inválida rechazada", firmaMal.status === 400);

  // 1c. La firma aparece en el listado para admin
  const { data: pros2 } = await api(T_ADMIN, "GET", "/api/profesionales");
  resultado("Firma visible en listado (admin)", pros2[0].firmaBase64 === firma);

  // 2. Admisión con signos vitales múltiples (2 evoluciones)
  const { data: pacientes } = await api(T_ADMIN, "GET", "/api/pacientes?q=10203040");
  const adm = await api(T_ADMIN, "POST", "/api/admisiones", {
    pacienteId: pacientes[0].id, tipo: "HOSPITALIZACION", motivoIngreso: "Prueba sprint 4",
  });
  // crear admisión de consulta externa (no requiere cama)
  const adm2 = await api(T_ADMIN, "POST", "/api/admisiones", {
    pacienteId: pacientes[0].id, tipo: "CONSULTA_EXTERNA", motivoIngreso: "Prueba sprint 4",
  });
  const admisionId = adm2.data.id;

  await api(T_MED, "POST", "/api/atenciones", {
    admisionId, motivoConsulta: "Control", enfermedadActual: "Evolución estable",
    diagnosticoPrincipal: "I10", tensionSistolica: 150, tensionDiastolica: 95,
    frecuenciaCardiaca: 88, temperatura: 36.5, saturacionO2: 96,
  });
  await api(T_MED, "POST", "/api/atenciones", {
    admisionId, motivoConsulta: "Control 2", enfermedadActual: "Mejoría",
    diagnosticoPrincipal: "I10", tensionSistolica: 130, tensionDiastolica: 85,
    frecuenciaCardiaca: 76, temperatura: 36.2, saturacionO2: 98,
  });

  // 3. Serie de signos vitales
  const { data: sv } = await api(T_MED, "GET", `/api/atenciones/signos-vitales?admisionId=${admisionId}`);
  resultado("Serie de signos vitales", sv.length === 2 && sv[0].tensionSistolica === 150 && sv[1].tensionSistolica === 130,
    `${sv.length} mediciones (TA 150→130)`);

  // 4. Referencia
  const ref = await api(T_MED, "POST", "/api/referencias", {
    pacienteId: pacientes[0].id, admisionId, tipo: "REFERENCIA",
    institucion: "Hospital Departamental", servicio: "Psiquiatría",
    motivo: "Requiere valoración psiquiátrica especializada",
    resumenClinico: "Paciente con cuadro depresivo moderado, sin respuesta a tratamiento inicial",
    diagnostico: "F329", recomendaciones: "Valoración urgente por psiquiatría",
  });
  resultado("Referencia creada", ref.status === 201, `a ${ref.data.institucion}`);

  // 4b. Contrarreferencia
  const contra = await api(T_MED, "POST", "/api/referencias", {
    pacienteId: pacientes[0].id, tipo: "CONTRAREFERENCIA",
    institucion: "Hospital Departamental", motivo: "Retorno para seguimiento ambulatorio",
    resumenClinico: "Paciente valorado, ajuste de tratamiento realizado",
    diagnostico: "F329", recomendaciones: "Control por medicina general en 15 días",
  });
  resultado("Contrarreferencia creada", contra.status === 201);

  // 4c. Recepción no puede crear referencias
  const T_ADM = await login("admisiones@clinica.local");
  const refRecep = await api(T_ADM, "POST", "/api/referencias", {
    pacienteId: pacientes[0].id, tipo: "REFERENCIA", institucion: "X",
    motivo: "motivo largo", resumenClinico: "resumen largo", diagnostico: "A01",
  });
  resultado("Recepción no puede crear referencias", refRecep.status === 403);

  // 4d. Listado
  const { data: refs } = await api(T_MED, "GET", `/api/referencias?pacienteId=${pacientes[0].id}`);
  resultado("Listado de referencias", refs.length >= 2, `${refs.length} documentos`);

  // 5. Auditoría de impresión (evento desde frontend)
  const imprimir = await api(T_MED, "POST", "/api/auditoria/registrar", {
    accion: "IMPRIMIR_HC", entidad: "PACIENTE", entidadId: pacientes[0].id,
    detalle: "Impresión de historia clínica de Juan Carlos Pérez",
  });
  resultado("Impresión de HC registrada en auditoría", imprimir.status === 201);

  // 5b. Acción no permitida desde frontend
  const falso = await api(T_MED, "POST", "/api/auditoria/registrar", { accion: "ELIMINAR", entidad: "X" });
  resultado("Acción no autorizada rechazada en log", falso.status === 400);

  // 6. La auditoría captura todo el flujo
  const { data: logs } = await api(T_ADMIN, "GET", "/api/auditoria?limite=6");
  console.log("   Últimos eventos de auditoría:");
  logs.slice(0, 6).forEach((l) => console.log(`   • [${l.accion}] ${l.entidad}: ${l.detalle ?? ""}`));
  const hayImpresion = logs.some((l) => l.accion === "IMPRIMIR_HC");
  const hayReferencia = logs.some((l) => l.accion === "CREAR" && l.entidad === "REFERENCIA");
  resultado("Auditoría contiene IMPRIMIR_HC y REFERENCIA", hayImpresion && hayReferencia);

  console.log("\n🏁 Pruebas del Sprint 4 terminadas");
})();
