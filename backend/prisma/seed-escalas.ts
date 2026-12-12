// ============================================================================
// Semilla: escalas clínicas valoradas y plantillas de consentimientos
// ============================================================================
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const OPCION_SINO = [
  { valor: 0, etiqueta: "No" },
  { valor: 1, etiqueta: "Sí" },
];

// Opciones PHQ-9 / GAD-7: 0-3 según frecuencia
const OPCION_PHQ = [
  { valor: 0, etiqueta: "Nunca" },
  { valor: 1, etiqueta: "Varios días" },
  { valor: 2, etiqueta: "Más de la mitad de los días" },
  { valor: 3, etiqueta: "Casi todos los días" },
];

const ESCALAS = [
  {
    codigo: "PLUTCHIK",
    nombre: "Escala de riesgo suicida de Plutchik",
    descripcion: "Tamizaje de riesgo suicida. 8 ítems sí/no. Puntaje 0-8. Usar siempre en valoración de salud mental.",
    preguntasJson: [
      { id: 1, texto: "¿Se ha sentido tan deprimido que ve el futuro sin esperanza?", opciones: OPCION_SINO },
      { id: 2, texto: "¿Ha pensado que estaría mejor muerto o de que alguien se libraría de usted?", opciones: OPCION_SINO },
      { id: 3, texto: "¿Se ha sentido culpable o con remordimientos?", opciones: OPCION_SINO },
      { id: 4, texto: "¿Tiene dificultad para concentrarse o pensar con claridad?", opciones: OPCION_SINO },
      { id: 5, texto: "¿Ha perdido interés en las cosas que antes disfrutaba?", opciones: OPCION_SINO },
      { id: 6, texto: "¿Se siente triste o desanimado?", opciones: OPCION_SINO },
      { id: 7, texto: "¿Tiene dificultad para dormir?", opciones: OPCION_SINO },
      { id: 8, texto: "¿Se ha sentido agotado, sin energía?", opciones: OPCION_SINO },
    ],
    interpretacionJson: [
      { min: 0, max: 2, etiqueta: "Riesgo bajo" },
      { min: 3, max: 5, etiqueta: "Riesgo moderado — valorar por psicología/psiquiatría" },
      { min: 6, max: 8, etiqueta: "RIESGO ALTO — requiere intervención inmediata" },
    ],
  },
  {
    codigo: "PHQ9",
    nombre: "Cuestionario de salud del paciente PHQ-9 (depresión)",
    descripcion: "Tamizaje de depresión. 9 ítems, cada uno 0-3. Puntaje total 0-27.",
    preguntasJson: [
      { id: 1, texto: "Poco interés o placer en hacer cosas", opciones: OPCION_PHQ },
      { id: 2, texto: "Se ha sentido deprimido o desesperanzado", opciones: OPCION_PHQ },
      { id: 3, texto: "Problemas para dormir, quedarse dormido o dormir demasiado", opciones: OPCION_PHQ },
      { id: 4, texto: "Se ha sentido cansado o con poca energía", opciones: OPCION_PHQ },
      { id: 5, texto: "Poco apetito o comer en exceso", opciones: OPCION_PHQ },
      { id: 6, texto: "Se ha sentido mal consigo mismo o que es un fracaso", opciones: OPCION_PHQ },
      { id: 7, texto: "Problemas para concentrarse (leer, trabajar, estudiar)", opciones: OPCION_PHQ },
      { id: 8, texto: "Moverse o hablar lentamente, o lo contrario: inquieto", opciones: OPCION_PHQ },
      { id: 9, texto: "Pensamientos de que estaría mejor muerto o de hacerse daño", opciones: OPCION_PHQ },
    ],
    interpretacionJson: [
      { min: 0, max: 4, etiqueta: "Depresión mínima" },
      { min: 5, max: 9, etiqueta: "Depresión leve" },
      { min: 10, max: 14, etiqueta: "Depresión moderada" },
      { min: 15, max: 19, etiqueta: "Depresión moderadamente severa" },
      { min: 20, max: 27, etiqueta: "Depresión severa" },
    ],
  },
  {
    codigo: "GAD7",
    nombre: "Escala GAD-7 (ansiedad)",
    descripcion: "Tamizaje de ansiedad. 7 ítems, cada uno 0-3. Puntaje total 0-21.",
    preguntasJson: [
      { id: 1, texto: "Se ha sentido nervioso, ansioso o al borde", opciones: OPCION_PHQ },
      { id: 2, texto: "No ha podido dejar de preocuparse o controlar la preocupación", opciones: OPCION_PHQ },
      { id: 3, texto: "Se ha preocupado demasiado por diferentes cosas", opciones: OPCION_PHQ },
      { id: 4, texto: "Ha tenido dificultad para relajarse", opciones: OPCION_PHQ },
      { id: 5, texto: "Se ha sentido tan inquieto que es difícil quedarse quieto", opciones: OPCION_PHQ },
      { id: 6, texto: "Se ha sentido irritable o facilmente enfadado", opciones: OPCION_PHQ },
      { id: 7, texto: "Ha sentido miedo de que algo terrible pueda pasar", opciones: OPCION_PHQ },
    ],
    interpretacionJson: [
      { min: 0, max: 4, etiqueta: "Ansiedad mínima" },
      { min: 5, max: 9, etiqueta: "Ansiedad leve" },
      { min: 10, max: 14, etiqueta: "Ansiedad moderada" },
      { min: 15, max: 21, etiqueta: "Ansiedad severa" },
    ],
  },
  {
    codigo: "MINIMENTAL",
    nombre: "Mini-Mental State Examination (MMSE / Lobo)",
    descripcion: "Cognición global. 30 puntos. Orientación temporal (5), espacial (5), memoria (3), atención/cálculo (5), recuerdo (3), lenguaje (8), praxia (1).",
    preguntasJson: [
      { id: 1, texto: "Orientación temporal: ¿Qué día de la semana es?", opciones: OPCION_SINO },
      { id: 2, texto: "Orientación temporal: ¿Qué día del mes es?", opciones: OPCION_SINO },
      { id: 3, texto: "Orientación temporal: ¿Qué mes es?", opciones: OPCION_SINO },
      { id: 4, texto: "Orientación temporal: ¿Qué año es?", opciones: OPCION_SINO },
      { id: 5, texto: "Orientación temporal: ¿Qué estación del año es?", opciones: OPCION_SINO },
      { id: 6, texto: "Orientación espacial: ¿En qué departamento/estado estamos?", opciones: OPCION_SINO },
      { id: 7, texto: "Orientación espacial: ¿En qué país estamos?", opciones: OPCION_SINO },
      { id: 8, texto: "Orientación espacial: ¿En qué ciudad estamos?", opciones: OPCION_SINO },
      { id: 9, texto: "Orientación espacial: ¿En qué lugar/edificio estamos?", opciones: OPCION_SINO },
      { id: 10, texto: "Orientación espacial: ¿En qué piso estamos?", opciones: OPCION_SINO },
      { id: 11, texto: "Memoria inmediata: repite las 3 palabras (casa, perro, flor) — palabra 1", opciones: OPCION_SINO },
      { id: 12, texto: "Memoria inmediata: palabra 2", opciones: OPCION_SINO },
      { id: 13, texto: "Memoria inmediata: palabra 3", opciones: OPCION_SINO },
      { id: 14, texto: "Atención y cálculo: restar de 7 en 7 (93)", opciones: OPCION_SINO },
      { id: 15, texto: "Atención y cálculo (86)", opciones: OPCION_SINO },
      { id: 16, texto: "Atención y cálculo (79)", opciones: OPCION_SINO },
      { id: 17, texto: "Atención y cálculo (72)", opciones: OPCION_SINO },
      { id: 18, texto: "Atención y cálculo (65)", opciones: OPCION_SINO },
      { id: 19, texto: "Recuerdo diferido: palabra 1", opciones: OPCION_SINO },
      { id: 20, texto: "Recuerdo diferido: palabra 2", opciones: OPCION_SINO },
      { id: 21, texto: "Recuerdo diferido: palabra 3", opciones: OPCION_SINO },
      { id: 22, texto: "Lenguaje: nombra un reloj (2 puntos: 2 objetos)", opciones: [{ valor: 0, etiqueta: "Incorrecto" }, { valor: 2, etiqueta: "Correcto" }] },
      { id: 23, texto: "Lenguaje: repite 'ni si, ni no, ni pero'", opciones: OPCION_SINO },
      { id: 24, texto: "Lenguaje: obedece 'tome el papel con la mano derecha' (3 pasos)", opciones: [{ valor: 0, etiqueta: "No los ejecuta" }, { valor: 3, etiqueta: "Ejecuta los 3" }] },
      { id: 25, texto: "Lenguaje: escribe una frase", opciones: OPCION_SINO },
      { id: 26, texto: "Lenguaje: copia los dos pentágonos", opciones: OPCION_SINO },
      { id: 27, texto: "Praxia: realiza la orden 'cierre los ojos'", opciones: OPCION_SINO },
    ],
    interpretacionJson: [
      { min: 24, max: 30, etiqueta: "Cognición normal" },
      { min: 19, max: 23, etiqueta: "Déficit cognitivo leve" },
      { min: 10, max: 18, etiqueta: "Déficit cognitivo moderado" },
      { min: 0, max: 9, etiqueta: "Déficit cognitivo grave" },
    ],
  },
  {
    codigo: "BARTHEL",
    nombre: "Índice de Barthel (independencia para actividades de la vida diaria)",
    descripcion: "Funcionalidad en AVD. Puntaje total 0-100. Útil en hospitalización.",
    preguntasJson: [
      { id: 1, texto: "Comer", opciones: [{ valor: 10, etiqueta: "Independiente" }, { valor: 5, etiqueta: "Necesita ayuda" }, { valor: 0, etiqueta: "Dependente" }] },
      { id: 2, texto: "Bañarse", opciones: [{ valor: 5, etiqueta: "Independiente" }, { valor: 0, etiqueta: "Dependente" }] },
      { id: 3, texto: "Vestirse", opciones: [{ valor: 10, etiqueta: "Independiente" }, { valor: 5, etiqueta: "Necesita ayuda" }, { valor: 0, etiqueta: "Dependente" }] },
      { id: 4, texto: "Arreglarse (aseo, peinarse, afeitarse)", opciones: [{ valor: 5, etiqueta: "Independiente" }, { valor: 0, etiqueta: "Dependente" }] },
      { id: 5, texto: "Control de deposición", opciones: [{ valor: 10, etiqueta: "Continente" }, { valor: 5, etiqueta: "Accidente ocasional" }, { valor: 0, etiqueta: "Incontinente" }] },
      { id: 6, texto: "Control de micción", opciones: [{ valor: 10, etiqueta: "Continente" }, { valor: 5, etiqueta: "Accidente ocasional" }, { valor: 0, etiqueta: "Incontinente" }] },
      { id: 7, texto: "Uso del retrete", opciones: [{ valor: 10, etiqueta: "Independiente" }, { valor: 5, etiqueta: "Necesita ayuda" }, { valor: 0, etiqueta: "Dependente" }] },
      { id: 8, texto: "Traslado silla-cama", opciones: [{ valor: 15, etiqueta: "Independiente" }, { valor: 10, etiqueta: "Mínima ayuda" }, { valor: 5, etiqueta: "Gran ayuda" }, { valor: 0, etiqueta: "Dependente" }] },
      { id: 9, texto: "Deambulación", opciones: [{ valor: 15, etiqueta: "Independiente" }, { valor: 10, etiqueta: "Con ayuda mínima" }, { valor: 5, etiqueta: "En silla de ruedas" }, { valor: 0, etiqueta: "Dependente" }] },
      { id: 10, texto: "Escaleras", opciones: [{ valor: 10, etiqueta: "Independiente" }, { valor: 5, etiqueta: "Necesita ayuda" }, { valor: 0, etiqueta: "Dependente" }] },
    ],
    interpretacionJson: [
      { min: 100, max: 100, etiqueta: "Independiente" },
      { min: 91, max: 99, etiqueta: "Dependencia leve" },
      { min: 61, max: 90, etiqueta: "Dependencia moderada" },
      { min: 21, max: 60, etiqueta: "Dependencia grave" },
      { min: 0, max: 20, etiqueta: "Dependencia total" },
    ],
  },
];

const PLANTILLAS_CONSENTIMIENTO = [
  {
    nombre: "Autorización de tratamiento de datos personales (Ley 1581 de 2012)",
    texto: `Autorizo de manera libre, expresa e informada a [INSTITUCION] para que trate, recolecte, almacene, use, circule y suprima mis datos personales y datos de salud (sensibles), conforme a la Ley 1581 de 2012 y la política de privacidad de la institución, con la finalidad de prestación de servicios de salud, facturación, investigación y gestión administrativa.

Paciente: [PACIENTE]
Documento: [DOCUMENTO]
Fecha: [FECHA]`,
  },
  {
    nombre: "Consentimiento informado para atención en salud mental",
    texto: `Yo, [PACIENTE], identificado(a) con documento [DOCUMENTO], manifiesto que he sido informado(a) de manera clara y comprensible sobre: la naturaleza de la atención en salud mental que se me va a brindar, los objetivos del tratamiento psicoterapéutico y/o farmacológico, los beneficios esperados, los riesgos y limitaciones, y las alternativas existentes.

Asimismo, entiendo que la información de mi historia clínica es confidencial y solo podrá ser usada conforme a la ley, con excepción de las situaciones de riesgo para mi vida o la de terceros en las cuales el profesional está obligado a actuar.

Autorizo el inicio del tratamiento propuesto y me comprometo a participar activamente en el plan terapéutico.

Fecha: [FECHA]`,
  },
  {
    nombre: "Consentimiento informado para procedimientos médicos",
    texto: `Yo, [PACIENTE], identificado(a) con documento [DOCUMENTO], declaro que el profesional de la salud me ha explicado de manera clara el procedimiento a realizar ([PROCEDIMIENTO]), sus beneficios, riesgos, complicaciones posibles y las alternativas disponibles, y he tenido la oportunidad de hacer preguntas.

De manera libre y voluntaria AUTORIZO la realización del procedimiento descrito.

Fecha: [FECHA]`,
  },
  {
    nombre: "Consentimiento informado para hospitalización",
    texto: `Yo, [PACIENTE], identificado(a) con documento [DOCUMENTO], autorizo mi ingreso y hospitalización en [INSTITUCION], así como la realización de los procedimientos, exámenes y tratamientos que el equipo médico considere necesarios para mi atención, los cuales me serán informados oportunamente.

Entiendo que puedo revocar esta autorización en cualquier momento, informando al personal de salud, y que mi egreso se realizará cuando mi condición clínica lo permita o por decisión informada contra recomendación médica.

Fecha: [FECHA]`,
  },
];

async function main() {
  console.log("🌱 Sembrando escalas clínicas y consentimientos...");

  for (const e of ESCALAS) {
    await prisma.escalaDefinicion.upsert({
      where: { codigo: e.codigo },
      update: { nombre: e.nombre, descripcion: e.descripcion, preguntasJson: e.preguntasJson as object, interpretacionJson: e.interpretacionJson as object },
      create: {
        codigo: e.codigo,
        nombre: e.nombre,
        descripcion: e.descripcion,
        preguntasJson: e.preguntasJson as object,
        interpretacionJson: e.interpretacionJson as object,
      },
    });
    console.log(`  ✓ Escala ${e.codigo}`);
  }

  for (const p of PLANTILLAS_CONSENTIMIENTO) {
    await prisma.consentimientoPlantilla.upsert({
      where: { nombre: p.nombre },
      update: { texto: p.texto },
      create: { nombre: p.nombre, texto: p.texto },
    });
    console.log(`  ✓ Plantilla: ${p.nombre}`);
  }

  console.log("\n✅ Escalas y consentimientos sembrados");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
