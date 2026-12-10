# Estrategia y Evidencia de Testing — Backend

Este documento detalla los tipos de pruebas automatizadas y manuales implementadas en **`Back-TP-DSW`**, las herramientas utilizadas, los comandos para ejecutarlas y la evidencia de ejecución más reciente.

---

## Herramientas utilizadas

- **Vitest (`vitest`)**: runner principal para pruebas unitarias y de integración, configurado en [`vitest.config.ts`](../vitest.config.ts).
- **`vitest-mock-extended`**: mocking tipado de `PrismaClient` y repositorios (`test/mocks/prisma.mock.ts`) para ejecutar pruebas deterministas sin depender de una base de datos externa.
- **Supertest (`supertest`)**: ejecución de peticiones HTTP reales contra la instancia de Express (`src/app.ts`) en los tests de integración.
- **V8 Coverage (`@vitest/coverage-v8`)**: generación de reportes de cobertura (`text`, `html`, `lcov`).
- **Colecciones `.http` (`test/*.http`)**: pruebas manuales de endpoints REST compatibles con REST Client de VS Code.

---

## Tipos de pruebas implementadas

### 1. Pruebas unitarias (`src/**/*.test.ts`)

Validan la lógica de negocio de servicios, repositorios, utilidades, middlewares y configuración de forma aislada mediante mocks.

| Archivo | Módulo / Alcance | Casos |
| --- | --- | ---: |
| `src/config/cors.config.test.ts` | Configuración de orígenes CORS en desarrollo y producción | 6 |
| `src/middlewares/rateLimit.middleware.test.ts` | Límites de tasa en rutas sensibles (`auth`, `checkout`) | 4 |
| `src/modules/auth/auth.service.test.ts` | Login, bloqueo por intentos fallidos, activación `PRE_AUTH` y JWT | 12 |
| `src/modules/classBooking/classBooking.service.test.ts` | Reservas, control de cupo, cancelación y reactivación | 20 |
| `src/modules/classSession/classSession.service.test.ts` | Creación de sesiones individuales y recurrentes, validaciones | 11 |
| `src/modules/classSession/recurrenceUtils.test.ts` | Generación de fechas para recurrencias semanales | 4 |
| `src/modules/exercise/exercise.repository.test.ts` | Consultas y filtros del repositorio de ejercicios | 2 |
| `src/modules/instructor/instructor.service.test.ts` | Gestión de instructores y alta vinculada a usuario | 6 |
| `src/modules/member/member.repository.test.ts` | Filtrado dinámico de socios por estado de membresía | 4 |
| `src/modules/member/member.service.test.ts` | Alta de socio con membresía inicial y sincronización de estado | 5 |
| `src/modules/membership/membership.service.test.ts` | Renovación, cancelación, vencimientos y recordatorios | 10 |
| `src/modules/payment/mercadopago.service.test.ts` | Creación de preferencias/órdenes y consulta de estado en Mercado Pago | 4 |
| `src/modules/payment/payment.repository.test.ts` | Persistencia y búsqueda de pagos por referencias externas | 4 |
| `src/modules/payment/payment.service.test.ts` | Cobros presenciales, renovación de períodos y procesamiento de webhooks | 20 |
| `src/modules/routine/routine.service.test.ts` | CRUD de rutinas, filtros por dificultad y permisos de instructor | 14 |
| `src/modules/routineExercise/routineExercise.service.test.ts` | Asociación y parametrización de ejercicios en rutinas | 8 |
| `src/modules/user/user.service.test.ts` | Gestión de usuarios, estados de cuenta y roles | 10 |
| `src/services/email/email.service.test.ts` | Envío de correos SMTP y modo simulación en consola | 4 |
| `src/shared/constants.test.ts` | Constantes compartidas y configuración base | 5 |
| **Subtotal unitarios** | **19 archivos** | **153** |

### 2. Pruebas de integración (`test/integration/**/*.test.ts`)

Levantan un servidor HTTP real sobre `src/app.ts` y ejercitan el pipeline completo de Express (enrutamiento, middlewares de autenticación/autorización, validación Zod, controladores, servicios y manejo centralizado de errores) con Prisma mockeado (`test/mocks/prisma.mock.ts`) y helpers JWT (`test/helpers/auth.helper.ts`).

| Archivo | Flujo verificado | Casos |
| --- | --- | ---: |
| `test/integration/auth.integration.test.ts` | Flujo completo de autenticación, activación de cuenta y manejo de credenciales inválidas | 8 |
| `test/integration/authorization.integration.test.ts` | Matriz RBAC (`ADMIN`, `INSTRUCTOR`, `MEMBER`), endpoints públicos, tokens expirados y protección de rutas | 26 |
| `test/integration/payment.mercadopago.integration.test.ts` | Flujo end-to-end de Checkout Pro, validación de permisos y procesamiento de webhooks de Mercado Pago | 20 |
| **Subtotal integración** | **3 archivos** | **54** |

### 3. Pruebas manuales HTTP (`test/*.http`)

El directorio [`test/`](../test) incluye colecciones de requests HTTP listas para ejecutar manualmente contra una instancia local o desplegada (`auth.http`, `authorization.http`, `classBooking.http`, `classSchedule.http`, `classSession.http`, `instructor.http`, `member.http`, `membership.http`, `membershipPlan.http`, `payment.http`, `plan.http`).

---

## Comandos para ejecutar los tests

Ejecutar desde la raíz de `Back-TP-DSW`:

```bash
# Ejecutar toda la suite (unitarios + integración)
pnpm test

# Ejecutar solo pruebas unitarias (src/**/*.test.ts)
pnpm test:unit

# Ejecutar solo pruebas de integración (test/integration/**/*.test.ts)
pnpm test:integration

# Ejecutar en modo watch durante el desarrollo
pnpm test:watch

# Ejecutar toda la suite con reporte de cobertura (text, html y lcov en coverage/)
pnpm test:coverage
```

Para ejecutar un archivo específico:

```bash
pnpm exec vitest run src/modules/payment/payment.service.test.ts
```

---

## Evidencia de ejecución

Resultado real obtenido al ejecutar `pnpm test` sobre el estado actual del repositorio:

```text
$ vitest run

 RUN  v5.0.1 /Back-TP-DSW

 ✓ src/services/email/email.service.test.ts (4 tests) 92ms
 ✓ src/modules/payment/payment.service.test.ts (20 tests) 102ms
 ✓ src/modules/instructor/instructor.service.test.ts (6 tests) 178ms
 ✓ src/middlewares/rateLimit.middleware.test.ts (4 tests) 118ms
 ✓ src/modules/routine/routine.service.test.ts (14 tests) 32ms
 ✓ src/modules/member/member.service.test.ts (5 tests) 87ms
 ✓ src/modules/membership/membership.service.test.ts (10 tests) 33ms
 ✓ src/modules/classBooking/classBooking.service.test.ts (20 tests) 56ms
 ✓ src/modules/classSession/classSession.service.test.ts (11 tests) 40ms
 ✓ test/integration/payment.mercadopago.integration.test.ts (20 tests) 267ms
 ✓ test/integration/authorization.integration.test.ts (26 tests) 297ms
 ✓ test/integration/auth.integration.test.ts (8 tests) 336ms
 ✓ src/modules/user/user.service.test.ts (10 tests) 23ms
 ✓ src/modules/auth/auth.service.test.ts (12 tests) 20ms
 ✓ src/modules/exercise/exercise.repository.test.ts (2 tests) 10ms
 ✓ src/modules/routineExercise/routineExercise.service.test.ts (8 tests) 25ms
 ✓ src/modules/member/member.repository.test.ts (4 tests) 10ms
 ✓ src/modules/classSession/recurrenceUtils.test.ts (4 tests) 17ms
 ✓ src/shared/constants.test.ts (5 tests) 9ms
 ✓ src/config/cors.config.test.ts (6 tests) 10ms
 ✓ src/modules/payment/payment.repository.test.ts (4 tests) 11ms
 ✓ src/modules/payment/mercadopago.service.test.ts (4 tests) 7ms

 Test Files  22 passed (22)
      Tests  207 passed (207)
   Duration  4.11s
```

---

## Tests complementarios en el Frontend (`Front-TP-DSW`)

El sistema se valida además desde el repositorio [`Front-TP-DSW`](https://github.com/AlejoMistra/Front-TP-DSW) (ver detalle en [`Front-TP-DSW/docs/README.md`](https://github.com/AlejoMistra/Front-TP-DSW/blob/main/docs/README.md)):

- **Pruebas unitarias Frontend (Vitest + Testing Library)**: **3 archivos, 24 tests pasados** (`useMemberClasses`, `ClassSessionCard`, `ClassDateSelector`).
- **Pruebas End-to-End (Playwright)**: flujo real completo contra backend + MySQL en `gym-frontend/e2e/membership-plans.spec.ts` (login como `ADMIN`, alta de plan de membresía, verificación de persistencia tras recarga y eliminación).
