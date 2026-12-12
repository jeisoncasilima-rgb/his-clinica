# 🏥 HIS Clínica — Sistema de Información en Salud

Sistema moderno para clínica colombiana con **consulta externa y hospitalización**.
Reemplaza software legado con una solución web, en la nube y alineada con la normatividad colombiana.

## Módulos del MVP

| Módulo | Descripción |
|---|---|
| 🧑‍🤝‍🧑 **Pacientes** | Registro con tipos de documento colombianos, régimen, EPS, alergias |
| 📅 **Agenda** | Citas médicas con validación de cruce de horarios, confirmación, cancelación |
| 🛏️ **Admisiones** | Consulta externa, urgencias y hospitalización con censo de camas en tiempo real |
| 📝 **Historia Clínica** | Anamnesis, signos vitales, diagnósticos CIE-10, formulación POS/NO POS, incapacidades |
| 🧾 **Facturación + RIPS** | Convenios con manuales tarifarios (SOAT/ISS/propio), factura electrónica y generación de RIPS JSON (Res. 2275/2023) |

## Stack tecnológico

- **Backend:** Node.js + Express + TypeScript + Prisma ORM
- **Base de datos:** PostgreSQL
- **Frontend:** React 18 + TypeScript + Vite + React Router
- **Autenticación:** JWT con roles (ADMIN, MEDICO, ENFERMERO, ADMISIONISTA, FACTURADOR)

## Puesta en marcha

### 1. Base de datos

Crea la base de datos en PostgreSQL:

```sql
CREATE DATABASE his_clinica;
```

### 2. Backend

```bash
cd backend
cp .env.example .env        # Edita DATABASE_URL con tu usuario/password de PostgreSQL
npm install
npm run prisma:generate
npm run prisma:push         # Crea las tablas
npm run prisma:seed         # Datos iniciales (usuarios, catálogos, camas)
npm run dev                 # API en http://localhost:4000
```

### 3. Frontend

```bash
cd frontend
npm install
npm run dev                 # App en http://localhost:5173
```

## 🔐 Permisos por rol

| Acción | Admin | Médico | Recepción | Facturación |
|---|:---:|:---:|:---:|:---:|
| Ver pacientes | ✅ | ✅ | ✅ | ✅ |
| Crear paciente | ✅ | ❌ | ✅ | ❌ |
| Editar / eliminar paciente | ✅ | ❌ | ❌ | ❌ |
| Programar / cancelar citas | ✅ | ❌ | ✅ | ❌ |
| Ver agenda | Todas | Solo las suyas | Todas | ❌ |
| Iniciar atención / historia clínica | ✅ | ✅ (desde su agenda) | ❌ | ❌ |
| Admisiones y censo de camas | ✅ | Solo lectura | ✅ | ❌ |
| Egresar paciente | ✅ | ❌ | ✅ | ❌ |
| Facturar, emitir y descargar RIPS | ✅ | ❌ | ❌ | ✅ |
| Gestión de usuarios | ✅ | ❌ | ❌ | ❌ |

Los permisos se validan **dos veces**: en la interfaz (se ocultan los botones) y en el backend (cada ruta de la API verifica el rol del token JWT — devuelve `403` si no tiene permiso).

El flujo del médico es: entra a **Agenda** → ve solo sus citas → botón **🩺 Atender** → se crea la admisión automáticamente → se abre el formulario de historia clínica → la cita queda marcada como ATENDIDA.

### 4. Usuarios de prueba (password: `admin123`)

| Email | Rol | Acceso |
|---|---|---|
| admin@clinica.local | ADMIN | Todo |
| medico@clinica.local | MEDICO | Historia clínica, pacientes |
| admisiones@clinica.local | ADMISIONISTA | Pacientes, agenda, admisiones |
| facturacion@clinica.local | FACTURADOR | Facturación y RIPS |

## Flujo típico de uso

1. **Admisionista** registra al paciente y crea la admisión (asignando cama si es hospitalización)
2. **Médico** abre la admisión y registra la atención en la historia clínica (diagnóstico CIE-10, fórmulas)
3. **Facturador** crea la factura vinculada a la admisión, la emite y el sistema **genera el RIPS JSON** automáticamente
4. El JSON RIPS se descarga y se carga al validador del Ministerio (SISPRO)

## Estructura del proyecto

```
his-clinica/
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma      # Modelo de datos completo
│   │   └── seed.ts            # Datos iniciales
│   └── src/
│       ├── index.ts           # Punto de entrada
│       ├── app.ts             # Express app
│       ├── middleware/auth.ts # JWT + roles
│       ├── routes/            # API REST por módulo
│       └── utils/rips.ts      # Generador RIPS Res. 2275
└── frontend/
    └── src/
        ├── App.tsx            # Router + sesión
        ├── api.ts             # Cliente HTTP
        └── pages/             # Pantallas por módulo
```

## ⚠️ Pendientes antes de producción

- [ ] Validar el JSON RIPS contra el validador oficial SISPRO y ajustar campos del anexo técnico
- [ ] Integrar factura electrónica con proveedor tecnológico certificado por la DIAN
- [ ] Completar catálogos CIE-10 y CUPS oficiales completos (cargar archivos del Ministerio)
- [ ] Agregar código DANE del municipio de residencia del paciente (requerido en RIPS)
- [ ] Numeración de facturas con resolución DIAN (prefijo + rango autorizado)
- [ ] Firma electrónica del profesional (Ley 527/1999)
- [ ] Política de tratamiento de datos (Ley 1581/2012) y consentimiento informado digital
- [ ] Migrar `numeroFactura` a una secuencia de base de datos transaccional

## Roadmap fase 2

- Farmacia e inventarios (Kardex, vencimientos)
- Laboratorio clínico (LIS) e imagenología (RIS)
- Cirugía (programación de quirófanos, hojas de anestesia)
- Portal del paciente (citas en línea, resultados)
- Urgencias con triage Manchester
- Dashboards gerenciales e indicadores
