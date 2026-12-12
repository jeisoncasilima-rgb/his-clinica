# Análisis de brechas — Software actual vs HIS Clínica

**Cliente:** Clínica Especializada en Salud Mental Junior S.A.S
**Fecha:** 2026-10-02
**Fuente:** Capturas del software actual (ProSoft - COBOL) + menú principal y ficha de paciente

---

## 1. Lo que el software actual tiene (del menú PRINCIPAL)

| # | Función actual | Estado en HIS Clínica | Prioridad |
|---|---|---|---|
| 1 | Actualizar pacientes | ✅ Hecho (CRUD completo con permisos) | — |
| 2 | **Notas terapia y nutrición** (psicología, trabajo social, terapia ocupacional) | ❌ Falta | 🔴 ALTA — es clínica de salud mental |
| 3 | Apertura historia clínica | ✅ Hecho (admisión + primera atención) | — |
| 4 | Evolución médica / control | ✅ Hecho (notas de evolución) | — |
| 5 | **Procesos de enfermería** (notas, signos, administración de medicamentos) | ❌ Falta | 🔴 ALTA (hospitalización) |
| 6 | Otros procesos historia | 🟡 Parcial | 🟡 Media |
| 7 | **Impresión de historia clínica (PDF)** | ❌ Falta | 🔴 ALTA (requisito legal y auditorías) |
| 8 | Procesos cirugía | ⏸️ No aplica aún (fase 2) | ⚪ Baja |
| 9 | Informe historia clínica | ❌ Falta | 🟡 Media |
| A | Otros formularios | ❌ Falta | 🟡 Media |
| B | **Referencia / Contrarreferencia** | ❌ Falta | 🟡 Media |
| C | **PQR** (peticiones, quejas, reclamos) | ❌ Falta | 🟡 Media (exigido en habilitación) |
| D | Actualización de tablas (fármacos, laboratorios, imágenes, órdenes, salas) | 🟡 Parcial (CIE-10, CUPS, tarifas) | 🟡 Media |
| E | Ayudas del sistema | ❌ Falta | ⚪ Baja |
| G | Imágenes asociadas al paciente | ❌ Falta | ⚪ Baja (fase 2) |
| H | **Traslado de pacientes en ambulancias** | ❌ Falta | ⚪ Baja |
| I | **Consulta SIUS Cundinamarca** (red departamental de salud mental) | ❌ Falta | 🟡 Media (integración externa) |
| J | Historia clínica P.I.C. | ❌ Falta | 🟡 Media |
| K | Estadística / interoperabilidad | ❌ Falta | 🟡 Media |
| L | **Imprimir consentimientos informados** | ❌ Falta | 🔴 ALTA (requisito legal) |

## 2. Datos de la ficha del paciente que faltan en nuestro modelo

Vistos en la pantalla "CLINICA ESPECIALIZADA EN SALUD MENTAL JUNIOR S.A.S":

- [ ] **Sucursal / sede** (multi-sede — clave para vender a otras clínicas)
- [ ] **Folio** de historia clínica
- [ ] **Estado de historia** (H.C. ABIERTA / CERRADA — la HC cerrada no debe poder editarse)
- [ ] **Ocupación** (catálogo con códigos, ej. 9999)
- [ ] **Etnia** (requerido en RIPS/datos sociodemográficos)
- [ ] **Entidad facturadora** vs entidad de afiliación (EPS paga ≠ EPS afilia)
- [ ] **Unidad de servicio** (HOSPITALIZACION / CONSULTA EXTERNA / URGENCIAS)
- [ ] Teléfono 1 y 2, acudiente/responsable
- [ ] **Consentimientos informados** por paciente (botón en ficha)
- [ ] **Ficha de Notificación Individual** — SIVIGILA (eventos de salud pública: intento de suicidio, violencias, trastornos... crítico en salud mental)

## 3. Requisitos para "visto bueno" y paso a producción (Colombia)

### Normativos (obligatorios)
- [ ] RIPS JSON validados en el **validador oficial SISPRO** (MinSalud)
- [ ] **Factura electrónica DIAN** con resolución de numeración propia + proveedor tecnológico
- [ ] Historia clínica según **Res. 1995/1999 y Res. 3100/2019** (componentes obligatorios)
- [ ] **Firma electrónica** del profesional en cada nota (Ley 527/1999): sello con fecha, hora, registro médico
- [ ] **Habeas Data** (Ley 1581/2012): política de datos, consentimiento, cifrado, aviso de privacidad
- [ ] **Auditoría**: registro de quién creó/editó cada nota de HC (inmutable)
- [ ] Historia clínica **cerrada = no editable** (solo adendas)
- [ ] Cargar catálogos completos: **CIE-10 completo, CUPS completo**, código DANE municipios
- [ ] Notificación SIVIGILA de eventos de interés en salud pública
- [ ] **REPS**: registro de la IPS y sus servicios habilitados

### Técnicos (producción)
- [ ] Backups automáticos de PostgreSQL (mínimo diario)
- [ ] HTTPS (certificado SSL), variables de entorno seguras, secretos fuera del código
- [ ] Numeración de facturas por secuencia transaccional (no por timestamp)
- [ ] Despliegue: servidor o nube (Railway/Render/VPS), dominio propio
- [ ] Monitoreo y logs

### Operativos (aceptación del cliente)
- [ ] **Migración de datos** desde el sistema COBOL (pacientes, HC abiertas, tarifarios)
- [ ] Capacitación por rol (recepción, médicos, enfermería, facturación)
- [ ] **Plan de pruebas UAT** con casos reales firmado por la clínica
- [ ] Período de operación en paralelo (2-4 semanas) antes de apagar el sistema viejo

## 4. Visión de producto (para distribuir a más clínicas)

Para convertirlo en un **SaaS multi-clínica** reconocido:

1. **Multi-tenant**: cada clínica con su propio espacio (NIT, logo, sedes, resolución DIAN, tarifarios)
2. **Plantillas de HC por especialidad**: salud mental, general, odontología... configurables sin programar
3. **Parametrización**: la clínica configura sus camas, servicios, convenios, macros de evolución
4. **Portal del paciente** + recordatorios WhatsApp
5. **API pública documentada** para integraciones
6. Onboarding autoservicio: la clínica se registra y empieza a trabajar el mismo día

## 5. Plan sugerido (orden de construcción)

### Sprint 3 (siguiente) — Salud mental y enfermería
1. Notas de enfermería (signos vitales seriados, administración de medicamentos, notas por turno)
2. Notas de otros profesionales: psicología, trabajo social, terapia ocupacional, nutrición
3. Ficha de paciente ampliada (ocupación, etnia, acudiente, estado HC)
4. Bloqueo de HC cerrada + firma digital simple (sello profesional)

### Sprint 4 — Legal y documentos
5. Consentimientos informados (crear, firmar, imprimir PDF)
6. Impresión de historia clínica completa en PDF
7. Referencia y contrarreferencia

### Sprint 5 — Cumplimiento
8. Carga de catálogos CIE-10/CUPS completos
9. Ficha SIVIGILA (notificación individual)
10. Validación RIPS contra SISPRO + ajustes

### Sprint 6 — Producción
11. Auditoría de cambios, backups, HTTPS, despliegue
12. Migración de datos y UAT con la clínica
