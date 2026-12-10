# Documentación de la API — Sistema de Gestión de Gimnasio (`back-tp-dsw`)

Documentación técnica completa de la API REST para la administración integral de un gimnasio: gestión de usuarios, socios, instructores, planes de membresía, membresías, pagos (presenciales y online con Mercado Pago), recordatorios de vencimiento por email, tipos de clase, sesiones individuales/recurrentes, reservas de clases, ejercicios y rutinas de entrenamiento.

---

## Tabla de contenidos

1. [Información general](#1-información-general)
2. [Autenticación y autorización](#2-autenticación-y-autorización)
3. [Convenciones generales](#3-convenciones-generales)
4. [Referencia de endpoints](#4-referencia-de-endpoints)
   - [4.1 Generales](#41-generales)
   - [4.2 Autenticación (`/api/auth`)](#42-autenticación-apiauth)
   - [4.3 Usuarios (`/api/users`)](#43-usuarios-apiusers)
   - [4.4 Socios (`/api/members`)](#44-socios-apimembers)
   - [4.5 Instructores (`/api/instructors`)](#45-instructores-apiinstructors)
   - [4.6 Planes de membresía (`/api/membership-plans`)](#46-planes-de-membresía-apimembership-plans)
   - [4.7 Membresías (`/api/memberships`)](#47-membresías-apimemberships)
   - [4.8 Pagos (`/api/payments`)](#48-pagos-apipayments)
   - [4.9 Tipos / Horarios de clase (`/api/classSchedules`)](#49-tipos--horarios-de-clase-apiclassschedules)
   - [4.10 Sesiones de clase (`/api/classSessions`)](#410-sesiones-de-clase-apiclasssessions)
   - [4.11 Reservas de clase (`/api/classBookings`)](#411-reservas-de-clase-apiclassbookings)
   - [4.12 Ejercicios (`/api/exercises`)](#412-ejercicios-apiexercises)
   - [4.13 Rutinas (`/api/routines`)](#413-rutinas-apiroutines)
   - [4.14 Ejercicios de rutina (`/api/routineExercise`)](#414-ejercicios-de-rutina-apiroutineexercise)

---

## 1. Información general

### Propósito

La API expone un backend RESTful modular por dominio orientado a cubrir la operación diaria de un gimnasio desde tres roles:

- **Administración (`ADMIN`)**: alta/baja/reactivación de socios e instructores, gestión de usuarios, planes, membresías, cobros manuales, envío de notificaciones de vencimiento por correo y programación de clases (individuales y periódicas).
- **Instructores (`INSTRUCTOR`)**: consulta de su perfil, socios, clases asignadas, gestión de ejercicios y creación/edición de rutinas de entrenamiento propias.
- **Socios (`MEMBER`)**: consulta y edición de su perfil, estado de su membresía, historial de pagos, renovación online de su plan mediante Mercado Pago Checkout Pro, consulta de rutinas/ejercicios y reserva/cancelación de sesiones de clase.

### Stack tecnológico

| Capa / Función | Tecnología |
| --- | --- |
| Entorno de ejecución | Node.js `>= 20.0.0` (ESM) |
| Framework HTTP | Express `5.x` |
| Lenguaje | TypeScript `6.x` |
| Base de datos | MySQL / MariaDB (TiDB Cloud en producción) |
| ORM y adaptador | Prisma ORM `7.x` + `@prisma/adapter-mariadb` |
| Validación de esquemas | Zod `4.x` + `prisma-zod-generator` |
| Autenticación y cifrado | JSON Web Tokens (`jsonwebtoken`) + `bcrypt` |
| Pasarela de pagos | Mercado Pago SDK (`mercadopago` — Orders API / Checkout Pro + Webhooks HMAC) |
| Correo electrónico | `nodemailer` (con modo simulación en consola si no se configura SMTP) |
| Seguridad HTTP | `cors`, `express-rate-limit` |
| Testing | Vitest + Supertest |
| Gestor de paquetes | `pnpm` |

### URL base y versión

- **Versión de la API**: `1.0.0`
- **URL base de negocio (desarrollo local)**: `http://localhost:3000/api`
- **Endpoints de infraestructura (sin prefijo `/api`)**: `http://localhost:3000/` y `http://localhost:3000/health`
- **Formato de datos**: `application/json` (codificación UTF-8). Todas las solicitudes con body deben incluir el header `Content-Type: application/json`.

### Cómo levantar el proyecto

#### Requisitos previos

- Node.js `>= 20.0.0`
- `pnpm` instalado globalmente
- Instancia de MySQL o MariaDB en ejecución con la base de datos creada (por defecto `tp_dsw`)

#### Variables de entorno (`.env`)

Copiar `.env.example` a `.env` en la raíz del proyecto y completar según el entorno:

| Variable | Obligatoria | Valor por defecto | Descripción |
| --- | --- | --- | --- |
| `PORT` | No | `3000` | Puerto HTTP en el que escucha el servidor (`0.0.0.0`). |
| `NODE_ENV` | No | `development` | Entorno (`development`, `production`, `test`). En `production` activa CORS estricto, `trust proxy` y rate limiting. |
| `DATABASE_URL` | Sí (CLI Prisma / Prod) | — | Connection string MySQL/MariaDB utilizada por Prisma CLI (`mysql://user:pass@host:port/db`). |
| `DATABASE_HOST` | Sí (si no hay `DATABASE_URL` en runtime) | `localhost` | Host de la base de datos para `@prisma/adapter-mariadb`. |
| `DATABASE_PORT` | No | `3306` | Puerto de MySQL/MariaDB. |
| `DATABASE_USER` | Sí (local) | `root` | Usuario de base de datos. |
| `DATABASE_PASSWORD` | Sí (local) | — | Contraseña de base de datos. |
| `DATABASE_NAME` | Sí (local) | `tp_dsw` | Nombre de la base de datos. |
| `JWT_SECRET` | Sí (Prod) | Clave dev por defecto | Secreto HMAC para firmar y verificar tokens JWT. |
| `FRONTEND_URL` | Sí en `production` | `http://localhost:5173` | Orígenes permitidos por CORS (separados por coma). En desarrollo se permite `*`. También se usa como URL del portal en emails. |
| `CORS_ORIGIN` | No | — | Alternativa a `FRONTEND_URL` para orígenes CORS en producción. |
| `TRUST_PROXY` | No | `1` en `production` | Cantidad de hops de proxy inverso para Express (`app.set('trust proxy', n)`). |
| `RATE_LIMIT_WINDOW_MS` | No | `900000` (15 min) | Ventana de tiempo del rate limiter (solo activo cuando `NODE_ENV=production`). |
| `RATE_LIMIT_MAX` | No | `100` | Máximo de peticiones por ventana para `/api`. |
| `AUTH_RATE_LIMIT_MAX` | No | `10` | Máximo de peticiones por ventana para `/api/auth`. |
| `CHECKOUT_RATE_LIMIT_MAX` | No | `20` | Máximo de peticiones por ventana para `/api/payments/checkout-order`. |
| `SMTP_HOST` | No | — | Servidor SMTP para envío de correos. Si falta `SMTP_HOST`, `SMTP_USER` o `SMTP_PASS`, los correos se simulan en consola (`simulated: true`). |
| `SMTP_PORT` | No | `587` | Puerto SMTP. |
| `SMTP_SECURE` | No | `false` (`true` si puerto `465`) | Uso de TLS implícito. |
| `SMTP_USER` | No | — | Usuario SMTP. |
| `SMTP_PASS` | No | — | Contraseña o App Password SMTP. |
| `EMAIL_FROM_NAME` | No | `MyGymManager` | Nombre del remitente en correos. |
| `EMAIL_FROM_ADDRESS` | No | `SMTP_USER` o `no-reply@mygymmanager.local` | Dirección del remitente. |
| `MERCADO_PAGO_ACCESS_TOKEN` | Sí para Checkout Pro | — | Access token de Mercado Pago Developers. |
| `MERCADO_PAGO_WEBHOOK_SECRET` | Sí para Webhooks | — | Clave secreta para validar la firma `x-signature` de webhooks de Mercado Pago. |
| `MERCADO_PAGO_BACK_URL_SUCCESS` | No | — | URL de retorno en el frontend tras pago aprobado. |
| `MERCADO_PAGO_BACK_URL_FAILURE` | No | — | URL de retorno en el frontend tras pago fallido. |
| `MERCADO_PAGO_BACK_URL_PENDING` | No | — | URL de retorno en el frontend tras pago pendiente. |

#### Comandos de instalación y ejecución

```bash
# 1. Copiar variables de entorno y editar credenciales
cp .env.example .env

# 2. Instalar dependencias (ejecuta prisma generate automáticamente en postinstall)
pnpm install

# 3. Generar cliente Prisma y esquemas Zod (si se modificó schema.prisma)
pnpm db:generate

# 4. Ejecutar migraciones de base de datos
pnpm db:migrate

# 5. (Opcional) Poblar datos iniciales de prueba
pnpm db:seed

# 6. Compilar y levantar en modo desarrollo (watch)
pnpm dev
```

Otros comandos disponibles:

| Comando | Descripción |
| --- | --- |
| `pnpm build` | Ejecuta `prisma generate` y compila TypeScript en `dist/`. |
| `pnpm start` | Inicia el servidor compilado (`node ./dist/server.js`). |
| `pnpm start:migrate` | Aplica migraciones pendientes (`prisma migrate deploy`) e inicia el servidor. |
| `pnpm db:deploy` | Aplica migraciones en entornos productivos sin generar nuevas. |
| `pnpm test` | Ejecuta toda la suite de pruebas (Vitest). |
| `pnpm test:unit` | Ejecuta los tests unitarios en `src/`. |
| `pnpm test:integration` | Ejecuta los tests de integración en `test/integration/`. |
| `pnpm test:coverage` | Ejecuta todos los tests y genera reporte de cobertura. |

#### Credenciales generadas por el seeder (`pnpm db:seed`)

| Rol | Email | Contraseña |
| --- | --- | --- |
| `ADMIN` | `admin@gym.com` | `admin1234` |
| `INSTRUCTOR` | `gabrielmartinez@gmail.com` | `instructor1234` |
| `MEMBER` | `juan.perez@example.com` | `member1234` |

---

## 2. Autenticación y autorización

### Mecanismo de autenticación (JWT)

La API utiliza **JSON Web Tokens (JWT)** sin estado (stateless).

- **Envío del token**: en el encabezado HTTP `Authorization` con el esquema `Bearer`:
  ```http
  Authorization: Bearer <token>
  ```
- **Payload del token**:
  ```json
  {
    "userId": 1,
    "role": "ADMIN",
    "iat": 1760000000,
    "exp": 1760086400
  }
  ```
- **Vigencia**: `24h`.
- **Bloqueo por fuerza bruta**: tras **5 intentos fallidos consecutivos** de login, la cuenta queda bloqueada durante **15 minutos** (`403 Forbidden`). Un inicio de sesión exitoso reinicia el contador.
- **Rate limiting en producción**: `/api/auth/*` limita a `10` requests cada 15 minutos por IP (configurable vía `AUTH_RATE_LIMIT_MAX`).

### Flujo de login y activación de cuenta

El sistema **no posee un endpoint de auto-registro público**. Las cuentas de socios e instructores son creadas por un usuario con rol `ADMIN` mediante `POST /api/members` o `POST /api/instructors` (o `POST /api/users`), lo cual genera un `User` con:

- `accountStatus: "PENDING_ACTIVATION"`
- Contraseña temporal por defecto (`member123` para socios, `instructor123` para instructores).

El flujo de primer ingreso funciona así:

1. El usuario inicia sesión en `POST /api/auth/login` con su email y contraseña provisoria.
2. Como `accountStatus === "PENDING_ACTIVATION"`, el backend emite un JWT restringido cuyo `role` en el token es `"PRE_AUTH"` (aunque `user.role` en el JSON informa su rol real).
3. Con un token `PRE_AUTH`, **cualquier endpoint protegido con `authorize(...)` responde `403 Forbidden`**. El único endpoint utilizable es `POST /api/auth/activate-account`.
4. El usuario llama a `POST /api/auth/activate-account` enviando el token `PRE_AUTH` y una `newPassword` (mínimo 8 caracteres y distinta a las contraseñas temporales por defecto).
5. La cuenta pasa a `accountStatus: "ACTIVE"` y el endpoint devuelve un **nuevo JWT definitivo** con el rol real (`ADMIN`, `INSTRUCTOR` o `MEMBER`).

### Roles del sistema

| Rol (`UserRole`) | Descripción |
| --- | --- |
| `ADMIN` | Administrativo del gimnasio. Acceso completo a gestión de usuarios, socios, instructores, planes, membresías, pagos, horarios, sesiones y reservas. |
| `INSTRUCTOR` | Profesor/entrenador. Consulta socios, planes, clases y sus propias sesiones; gestiona ejercicios y crea/modifica/elimina sus propias rutinas. |
| `MEMBER` | Socio del gimnasio. Consulta/edita su propio perfil, consulta su membresía y pagos, renueva su plan por Mercado Pago, consulta clases/rutinas/ejercicios y gestiona sus propias reservas. |
| `PRE_AUTH` | Rol temporal emitido en JWT para cuentas con `PENDING_ACTIVATION`. Solo habilita `POST /api/auth/activate-account`. |

### Matriz de permisos por endpoint

| Módulo | Método y ruta | `ADMIN` | `INSTRUCTOR` | `MEMBER` | Público / Especial |
| --- | --- | :---: | :---: | :---: | --- |
| **General** | `GET /` | Sí | Sí | Sí | Público |
| **General** | `GET /health` | Sí | Sí | Sí | Público |
| **Auth** | `POST /api/auth/login` | Sí | Sí | Sí | Público |
| **Auth** | `POST /api/auth/activate-account` | Sí | Sí | Sí | Requiere JWT (pensado para `PRE_AUTH`) |
| **Users** | `GET /api/users` | Sí | — | — | — |
| **Users** | `GET /api/users/:id` | Sí | — | — | — |
| **Users** | `POST /api/users` | Sí | — | — | — |
| **Users** | `PATCH /api/users/:id` | Sí | — | — | — |
| **Users** | `DELETE /api/users/:id` | Sí | — | — | — |
| **Members** | `GET /api/members/me` | — | — | Sí | — |
| **Members** | `PATCH /api/members/me` | — | — | Sí | — |
| **Members** | `GET /api/members` | Sí | Sí | — | — |
| **Members** | `GET /api/members/with-membership` | Sí | Sí | — | — |
| **Members** | `GET /api/members/:id` | Sí | Sí | — | — |
| **Members** | `POST /api/members` | Sí | — | — | — |
| **Members** | `PATCH /api/members/:id` | Sí | — | — | — |
| **Members** | `DELETE /api/members/:id` | Sí | — | — | — |
| **Members** | `PATCH /api/members/:id/reactivate` | Sí | — | — | — |
| **Instructors** | `GET /api/instructors` | Sí | — | — | — |
| **Instructors** | `GET /api/instructors/me` | — | Sí | — | — |
| **Instructors** | `GET /api/instructors/:id` | Sí | — | — | — |
| **Instructors** | `POST /api/instructors` | Sí | — | — | — |
| **Instructors** | `PATCH /api/instructors/:id` *(y alias `PUT`)* | Sí | — | — | — |
| **Instructors** | `DELETE /api/instructors/:id` | Sí | — | — | — |
| **Instructors** | `PATCH /api/instructors/:id/reactivate` | Sí | — | — | — |
| **Membership Plans** | `GET /api/membership-plans` | Sí | Sí | Sí | — |
| **Membership Plans** | `GET /api/membership-plans/:id` | Sí | Sí | Sí | — |
| **Membership Plans** | `POST /api/membership-plans` | Sí | — | — | — |
| **Membership Plans** | `PATCH /api/membership-plans/:id` | Sí | — | — | — |
| **Membership Plans** | `DELETE /api/membership-plans/:id` | Sí | — | — | — |
| **Memberships** | `GET /api/memberships` | Sí | — | — | — |
| **Memberships** | `GET /api/memberships/me` | — | — | Sí | — |
| **Memberships** | `GET /api/memberships/member/:memberId` | Sí | — | — | — |
| **Memberships** | `GET /api/memberships/:id` | Sí | — | — | — |
| **Memberships** | `POST /api/memberships` | Sí | — | — | — |
| **Memberships** | `PATCH /api/memberships/:id` | Sí | — | — | — |
| **Memberships** | `DELETE /api/memberships/:id` | Sí | — | — | — |
| **Memberships** | `POST /api/memberships/:id/send-expiration-notice` | Sí | — | — | — |
| **Memberships** | `POST /api/memberships/send-batch-expiration-notices` | Sí | — | — | — |
| **Memberships** | `GET /api/memberships/:membershipId/payments` | Sí | — | — | — |
| **Memberships** | `POST /api/memberships/:membershipId/payments` | Sí | — | — | — |
| **Payments** | `GET /api/payments` | Sí | — | — | — |
| **Payments** | `GET /api/payments/me` | — | — | Sí | — |
| **Payments** | `GET /api/payments/me/:id/status` | — | — | Sí | Solo pagos propios |
| **Payments** | `GET /api/payments/:id` | Sí | — | — | — |
| **Payments** | `POST /api/payments` | Sí | — | — | — |
| **Payments** | `PATCH /api/payments/:id` | Sí | — | — | — |
| **Payments** | `DELETE /api/payments/:id` | Sí | — | — | — |
| **Payments** | `POST /api/payments/checkout-order` | — | — | Sí | — |
| **Payments** | `POST /api/payments/webhook` | — | — | — | Público con firma `x-signature` (Mercado Pago) |
| **Class Schedules** | `GET /api/classSchedules` | Sí | Sí | Sí | — |
| **Class Schedules** | `GET /api/classSchedules/:id` | Sí | Sí | Sí | — |
| **Class Schedules** | `GET /api/classSchedules/category/:category` | Sí | Sí | Sí | — |
| **Class Schedules** | `POST /api/classSchedules` | Sí | — | — | — |
| **Class Schedules** | `PUT /api/classSchedules/:id` | Sí | — | — | — |
| **Class Schedules** | `DELETE /api/classSchedules/:id` | Sí | — | — | — |
| **Class Sessions** | `GET /api/classSessions` | Sí | Sí | Sí | — |
| **Class Sessions** | `GET /api/classSessions/me` | — | Sí | — | — |
| **Class Sessions** | `GET /api/classSessions/:id` | Sí | Sí | Sí | — |
| **Class Sessions** | `GET /api/classSessions/instructor/:instructorId` | Sí | — | — | — |
| **Class Sessions** | `GET /api/classSessions/schedule/:classScheduleId` | Sí | Sí | Sí | — |
| **Class Sessions** | `GET /api/classSessions/:id/affected-bookings` | Sí | — | — | — |
| **Class Sessions** | `POST /api/classSessions` | Sí | — | — | — |
| **Class Sessions** | `PUT /api/classSessions/:id` | Sí | — | — | — |
| **Class Sessions** | `PATCH /api/classSessions/:id/cancel` | Sí | — | — | — |
| **Class Sessions** | `DELETE /api/classSessions/:id` | Sí | — | — | — |
| **Class Bookings** | `GET /api/classBookings` | Sí | Sí | — | — |
| **Class Bookings** | `GET /api/classBookings/me` | — | — | Sí | — |
| **Class Bookings** | `GET /api/classBookings/:id` | Sí | Sí | Sí* | *`MEMBER` solo accede a reservas propias |
| **Class Bookings** | `POST /api/classBookings` | Sí | — | Sí* | *`MEMBER` solo puede reservar para su propio `memberId` |
| **Class Bookings** | `PATCH /api/classBookings/:id` *(y alias `PUT`)* | Sí | — | Sí* | *`MEMBER` solo puede modificar reservas propias |
| **Class Bookings** | `DELETE /api/classBookings/:id` | Sí | — | Sí* | *`MEMBER` solo puede cancelar reservas propias |
| **Exercises** | `GET /api/exercises` | Sí | Sí | Sí | — |
| **Exercises** | `GET /api/exercises/:id` | Sí | Sí | Sí | — |
| **Exercises** | `POST /api/exercises` | Sí | Sí | — | — |
| **Exercises** | `PATCH /api/exercises/:id` | Sí | Sí | — | — |
| **Exercises** | `DELETE /api/exercises/:id` | Sí | — | — | — |
| **Routines** | `GET /api/routines` | Sí | Sí | Sí | — |
| **Routines** | `GET /api/routines/:id` | Sí | Sí | Sí | — |
| **Routines** | `POST /api/routines` | — | Sí | — | — |
| **Routines** | `PATCH /api/routines/:id` | — | Sí* | — | *Solo el instructor propietario de la rutina |
| **Routines** | `DELETE /api/routines/:id` | — | Sí* | — | *Solo el instructor propietario de la rutina |
| **Routine Exercises** | `GET /api/routineExercise` | Sí | Sí | Sí | — |
| **Routine Exercises** | `GET /api/routineExercise/:id` | Sí | Sí | Sí | — |
| **Routine Exercises** | `GET /api/routineExercise/routine/:routineId` | Sí | Sí | Sí | — |
| **Routine Exercises** | `POST /api/routineExercise` | Sí* | Sí* | — | *Ver nota de implementación en sección 4.14 |
| **Routine Exercises** | `PATCH /api/routineExercise/:id` | Sí* | Sí* | — | *Ver nota de implementación en sección 4.14 |
| **Routine Exercises** | `DELETE /api/routineExercise/:id` | Sí* | Sí* | — | *Ver nota de implementación en sección 4.14 |

---

## 3. Convenciones generales

### Formato de respuestas exitosas

La API retorna directamente el recurso o la estructura correspondiente sin envoltorios extra (`data`):

- **Recurso individual** (`200 OK` / `201 Created`): objeto JSON del recurso (el campo interno `deletedAt` se omite en todas las respuestas; `passwordHash` también se omite en `User`).
- **Listado paginado** (`200 OK`):
  ```json
  {
    "items": [ ... ],
    "total": 42,
    "page": 1,
    "limit": 10,
    "totalPages": 5
  }
  ```
- **Listados no paginados** (`200 OK`): array JSON `[ ... ]` (utilizado en endpoints `/me`, búsquedas por categoría/horario/instructor/rutina y `GET /api/routineExercise`).
- **Eliminación lógica (soft delete)**: `204 No Content` con cuerpo vacío.

### Formato estándar de respuestas de error

Todos los errores manejados por el middleware centralizado (`errorHandler`) devuelven la misma estructura JSON:

```json
{
  "statusCode": 400,
  "code": "VALIDATION_ERROR",
  "message": "Validación fallida en los datos enviados",
  "details": [
    {
      "field": "body.email",
      "message": "Email inválido"
    }
  ]
}
```

- `statusCode` (`number`): código de estado HTTP.
- `code` (`string`): código semántico de error (`VALIDATION_ERROR`, `BAD_REQUEST`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `INACTIVE_MEMBER_EXISTS`, `INACTIVE_INSTRUCTOR_EXISTS`, `TOO_MANY_REQUESTS`, `INTERNAL_SERVER_ERROR`, `INTERNAL_ERROR`).
- `message` (`string`): mensaje descriptivo en español.
- `details` (`Array<{ field?: string; message: string }> | object | null`): detalle de errores de validación por campo, metadatos adicionales de conflicto (por ejemplo en `INACTIVE_MEMBER_EXISTS`) o `null`.

> **Excepción puntual**: `POST /api/payments/webhook` responde `401` con `{ "error": "Invalid webhook signature" }` si la firma de Mercado Pago no es válida.

#### Errores de base de datos mapeados automáticamente (Prisma)

| Código Prisma | HTTP | `code` | Significado |
| --- | :---: | --- | --- |
| `P2002` | `409` | `CONFLICT` | Violación de restricción única (ej. reserva duplicada o sesión duplicada). |
| `P2003` | `409` | `CONFLICT` | Referencia a clave foránea inexistente. |
| `P2025` | `404` | `NOT_FOUND` | Recurso no encontrado en operación de actualización/eliminación. |

### Códigos HTTP utilizados

| Código | Significado | Cuándo se devuelve |
| :---: | --- | --- |
| `200` | OK | Consultas exitosas, actualizaciones (`PATCH`/`PUT`), login, activación, cancelación y envío de avisos. |
| `201` | Created | Creación exitosa de un nuevo recurso o de una orden de checkout. |
| `204` | No Content | Eliminación (soft delete) exitosa sin contenido de respuesta. |
| `400` | Bad Request | Error de validación Zod (`VALIDATION_ERROR`) o regla de entrada inválida (`BAD_REQUEST`). |
| `401` | Unauthorized | Token faltante, malformado, expirado o credenciales incorrectas (`UNAUTHORIZED`). |
| `403` | Forbidden | Usuario autenticado sin rol suficiente, token `PRE_AUTH`, cuenta deshabilitada/bloqueada o acceso a recurso ajeno (`FORBIDDEN`). |
| `404` | Not Found | El recurso o relación referenciada no existe o fue dado de baja (`NOT_FOUND`). |
| `409` | Conflict | Recurso duplicado, conflicto de horarios de instructor, cupo agotado, cooldown de aviso o membresía inválida (`CONFLICT`, `INACTIVE_MEMBER_EXISTS`, `INACTIVE_INSTRUCTOR_EXISTS`). |
| `429` | Too Many Requests | Límite de solicitudes por ventana excedido en producción (`TOO_MANY_REQUESTS`). |
| `500` | Internal Server Error | Error interno no controlado o fallo con proveedor externo como Mercado Pago (`INTERNAL_ERROR` / `INTERNAL_SERVER_ERROR`). |

### Paginación y filtros

#### Paginación estándar

Los endpoints de listado paginado aceptan los query params:

| Parámetro | Tipo | Default | Restricciones |
| --- | --- | :---: | --- |
| `page` | `number` | `1` | Entero positivo (`>= 1`). |
| `limit` | `number` | `10` | Entero positivo (`1` a `100`). *En `GET /api/classSessions` el default es `500` y el máximo `1000`.* |

#### Filtros específicos por recurso

| Endpoint | Query params adicionales |
| --- | --- |
| `GET /api/members/with-membership` | `membershipStatus` (`ACTIVE` \| `EXPIRED` \| `CANCELLED`) |
| `GET /api/payments` | `membershipId` (`number`) |
| `GET /api/classSessions` | `date` (`YYYY-MM-DD`), `startDate` (`YYYY-MM-DD`), `endDate` (`YYYY-MM-DD`) |
| `GET /api/exercises` | `muscleGroup` (`string`), `difficulty` (`DifficultyLevelExercise`), `name` (`string`) |
| `GET /api/routineExercise` | `routineId` (`number`) |

### Formato de fechas y horarios

- **Timestamps y fechas en respuestas JSON**: formato **ISO 8601 en UTC** (`YYYY-MM-DDTHH:mm:ss.sssZ`, ej. `"2026-10-15T14:30:00.000Z"`).
- **Fechas en el body de solicitudes**: se validan con `z.coerce.date()`, por lo que aceptan cadenas ISO 8601 (`"2026-10-15"` o `"2026-10-15T00:00:00.000Z"`).
- **Filtros de fecha por query param en `/api/classSessions`**: formato estricto `YYYY-MM-DD` (ej. `2026-10-15`).
- **Horas de clase (`startTime`, `endTime`)**: formato 24 horas `HH:mm` (ej. `"09:00"`, `"18:30"`).

### Enumeraciones del dominio

| Enum | Valores permitidos |
| --- | --- |
| `UserRole` | `ADMIN`, `INSTRUCTOR`, `MEMBER` |
| `AccountStatus` | `PENDING_ACTIVATION`, `ACTIVE`, `SUSPENDED` |
| `Status` *(socio)* | `ACTIVE`, `INACTIVE` |
| `docType` | `DNI`, `PASAPORTE` |
| `MembershipStatus` | `ACTIVE`, `CANCELLED`, `EXPIRED` |
| `PaymentMethod` | `CREDIT_CARD`, `DEBIT_CARD`, `TRANSFER`, `CASH`, `MERCADO_PAGO`, `OTHER` |
| `PaymentStatus` | `PENDING`, `APPROVED`, `REJECTED`, `CANCELLED` |
| `ClassCategory` | `CARDIO`, `CROSSFIT`, `DANCE`, `FUNCTIONAL`, `HIIT`, `OTHER`, `PILATES`, `SPINNING`, `STRETCHING`, `YOGA` |
| `ClassStatus` | `SCHEDULED`, `CANCELLED` |
| `ClassBookingStatus` | `CONFIRMED`, `CANCELLED` |
| `DifficultyLevelExercise` | `BEGINNER`, `INTERMEDIATE`, `ADVANCED` |
| `RecurrenceScope` | `this`, `following`, `all` |

---

## 4. Referencia de endpoints

> **Nota común sobre errores de seguridad**: salvo los endpoints marcados como públicos, todos los endpoints requieren un JWT válido y pueden devolver `401 Unauthorized` (token ausente, inválido o expirado), `403 Forbidden` (rol insuficiente o token `PRE_AUTH`), `429 Too Many Requests` (en producción si se supera el rate limit) y `500 Internal Server Error`. En cada bloque se detallan las respuestas específicas de éxito y los errores propios del endpoint.

---

### 4.1 Generales

#### `GET /`

- **Método y ruta**: `GET /`
- **Descripción**: Devuelve un mensaje de bienvenida y el mapa resumen de endpoints disponibles de la API.
- **Autenticación / roles**: Público (no requiere token).
- **Parámetros de ruta**: Ninguno.
- **Query params**: Ninguno.
- **Body**: Ninguno.
- **Respuestas**:
  - **`200 OK`**:
    ```json
    {
      "message": "Bienvenido a la API de gestión de gimnasio.",
      "endpoints": {
        "/": "GET: Resumen de la API",
        "/health": "GET: Verificar el estado del servidor",
        "/api/auth/login": "POST: Iniciar sesión"
      }
    }
    ```

---

#### `GET /health`

- **Método y ruta**: `GET /health`
- **Descripción**: Endpoint de verificación de salud (health check) del servidor. Utilizado también por Render para monitoreo.
- **Autenticación / roles**: Público (no requiere token).
- **Parámetros de ruta**: Ninguno.
- **Query params**: Ninguno.
- **Body**: Ninguno.
- **Respuestas**:
  - **`200 OK`**:
    ```json
    {
      "status": "ok",
      "uptime": 1245.67
    }
    ```

---

### 4.2 Autenticación (`/api/auth`)

#### `POST /api/auth/login`

- **Método y ruta**: `POST /api/auth/login`
- **Descripción**: Autentica un usuario con email y contraseña y devuelve un JWT válido por 24 horas. Si la cuenta está en estado `PENDING_ACTIVATION`, el token emitido tiene rol `PRE_AUTH` para que el usuario deba activar su cuenta antes de operar.
- **Autenticación / roles**: Público (no requiere token). Sujeto a `authLimiter` en producción.
- **Parámetros de ruta**: Ninguno.
- **Query params**: Ninguno.
- **Body**:
  | Campo | Tipo | Obligatorio | Restricciones |
  | --- | --- | :---: | --- |
  | `email` | `string` | Sí | Formato de email válido. |
  | `password` | `string` | Sí | Mínimo 1 carácter. |
- **Respuestas**:
  - **`200 OK`**:
    ```json
    {
      "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
      "user": {
        "id": 1,
        "email": "juan.perez@example.com",
        "role": "MEMBER",
        "accountStatus": "ACTIVE",
        "memberId": 3,
        "instructorId": null
      }
    }
    ```
  - **`400 Bad Request`**:
    ```json
    {
      "statusCode": 400,
      "code": "VALIDATION_ERROR",
      "message": "Validación fallida en los datos enviados",
      "details": [{ "field": "body.email", "message": "Email inválido" }]
    }
    ```
  - **`401 Unauthorized`**:
    ```json
    {
      "statusCode": 401,
      "code": "UNAUTHORIZED",
      "message": "Credenciales inválidas",
      "details": null
    }
    ```
  - **`403 Forbidden`** (cuenta deshabilitada o bloqueada tras 5 intentos fallidos):
    ```json
    {
      "statusCode": 403,
      "code": "FORBIDDEN",
      "message": "Cuenta bloqueada temporalmente por intentos fallidos. Intenta más tarde.",
      "details": null
    }
    ```
  - **`429 Too Many Requests`** (en producción):
    ```json
    {
      "statusCode": 429,
      "code": "TOO_MANY_REQUESTS",
      "message": "Demasiados intentos de autenticación, por favor intentá de nuevo más tarde",
      "details": null
    }
    ```

---

#### `POST /api/auth/activate-account`

- **Método y ruta**: `POST /api/auth/activate-account`
- **Descripción**: Activa una cuenta en estado `PENDING_ACTIVATION` definiendo la contraseña definitiva del usuario y devuelve un nuevo JWT con el rol real del usuario.
- **Autenticación / roles**: Requiere token JWT (principalmente el token `PRE_AUTH` obtenido al iniciar sesión con la contraseña provisoria). Sujeto a `authLimiter` en producción.
- **Parámetros de ruta**: Ninguno.
- **Query params**: Ninguno.
- **Body**:
  | Campo | Tipo | Obligatorio | Restricciones |
  | --- | --- | :---: | --- |
  | `newPassword` | `string` | Sí | Mínimo 8 caracteres. No puede coincidir con las contraseñas temporales por defecto (`member123` ni `instructor123`). |
- **Respuestas**:
  - **`200 OK`**:
    ```json
    {
      "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
      "user": {
        "id": 4,
        "email": "nuevo.socio@example.com",
        "role": "MEMBER",
        "accountStatus": "ACTIVE",
        "memberId": 10,
        "instructorId": null
      },
      "message": "Cuenta activada exitosamente. Ya puedes acceder al sistema."
    }
    ```
  - **`400 Bad Request`** (validación, contraseña igual a la provisoria o cuenta ya activa):
    ```json
    {
      "statusCode": 400,
      "code": "BAD_REQUEST",
      "message": "La nueva contraseña debe ser diferente a la contraseña temporal por defecto",
      "details": null
    }
    ```
  - **`401 Unauthorized`**:
    ```json
    {
      "statusCode": 401,
      "code": "UNAUTHORIZED",
      "message": "Token inválido o expirado",
      "details": null
    }
    ```

---

### 4.3 Usuarios (`/api/users`)

#### `GET /api/users`

- **Método y ruta**: `GET /api/users`
- **Descripción**: Obtiene el listado paginado de usuarios activos del sistema (sin incluir `passwordHash` ni `deletedAt`).
- **Autenticación / roles**: Requiere token. Rol: `ADMIN`.
- **Parámetros de ruta**: Ninguno.
- **Query params**:
  - `page` (`number`, opcional, default `1`): número de página (`>= 1`).
  - `limit` (`number`, opcional, default `10`): cantidad de elementos por página (`1`–`100`).
- **Body**: Ninguno.
- **Respuestas**:
  - **`200 OK`**:
    ```json
    {
      "items": [
        {
          "id": 1,
          "email": "admin@gym.com",
          "accountStatus": "ACTIVE",
          "role": "ADMIN",
          "isActive": true,
          "failedLoginAttempts": 0,
          "lockedUntil": null,
          "lastLoginAt": "2026-12-09T20:00:00.000Z",
          "createdAt": "2026-09-21T10:00:00.000Z",
          "updatedAt": "2026-12-09T20:00:00.000Z"
        }
      ],
      "total": 1,
      "page": 1,
      "limit": 10,
      "totalPages": 1
    }
    ```
  - **`400 Bad Request`**: parámetros `page`/`limit` inválidos.
  - **`401 Unauthorized`** / **`403 Forbidden`**: sin token o rol distinto de `ADMIN`.

---

#### `GET /api/users/:id`

- **Método y ruta**: `GET /api/users/:id`
- **Descripción**: Obtiene un usuario por su ID.
- **Autenticación / roles**: Requiere token. Rol: `ADMIN`.
- **Parámetros de ruta**:
  - `:id` (`number`): ID entero positivo del usuario.
- **Query params**: Ninguno.
- **Body**: Ninguno.
- **Respuestas**:
  - **`200 OK`**:
    ```json
    {
      "id": 1,
      "email": "admin@gym.com",
      "accountStatus": "ACTIVE",
      "role": "ADMIN",
      "isActive": true,
      "failedLoginAttempts": 0,
      "lockedUntil": null,
      "lastLoginAt": "2026-12-09T20:00:00.000Z",
      "createdAt": "2026-09-21T10:00:00.000Z",
      "updatedAt": "2026-12-09T20:00:00.000Z"
    }
    ```
  - **`400 Bad Request`**: `:id` no es entero positivo.
  - **`404 Not Found`**:
    ```json
    {
      "statusCode": 404,
      "code": "NOT_FOUND",
      "message": "Usuario con id 99 no encontrado",
      "details": null
    }
    ```

---

#### `POST /api/users`

- **Método y ruta**: `POST /api/users`
- **Descripción**: Crea un nuevo usuario en el sistema.
- **Autenticación / roles**: Requiere token. Rol: `ADMIN`.
- **Parámetros de ruta**: Ninguno.
- **Query params**: Ninguno.
- **Body**:
  | Campo | Tipo | Obligatorio | Restricciones |
  | --- | --- | :---: | --- |
  | `email` | `string` | Sí | Email válido y único. |
  | `role` | `UserRole` | Sí | `ADMIN` \| `INSTRUCTOR` \| `MEMBER`. |
  | `passwordHash` | `string \| null` | No | Hash de contraseña opcional. |
  | `accountStatus` | `AccountStatus` | No | `PENDING_ACTIVATION` (default) \| `ACTIVE` \| `SUSPENDED`. |
  | `isActive` | `boolean` | No | Default `true`. |
- **Respuestas**:
  - **`201 Created`**:
    ```json
    {
      "id": 12,
      "email": "admin2@gym.com",
      "accountStatus": "PENDING_ACTIVATION",
      "role": "ADMIN",
      "isActive": true,
      "failedLoginAttempts": 0,
      "lockedUntil": null,
      "lastLoginAt": null,
      "createdAt": "2026-12-09T20:10:00.000Z",
      "updatedAt": "2026-12-09T20:10:00.000Z"
    }
    ```
  - **`400 Bad Request`**: error de validación en los campos enviados.
  - **`409 Conflict`**:
    ```json
    {
      "statusCode": 409,
      "code": "CONFLICT",
      "message": "El email ingresado ya existe",
      "details": null
    }
    ```

---

#### `PATCH /api/users/:id`

- **Método y ruta**: `PATCH /api/users/:id`
- **Descripción**: Actualiza parcialmente los datos de un usuario existente.
- **Autenticación / roles**: Requiere token. Rol: `ADMIN`.
- **Parámetros de ruta**:
  - `:id` (`number`): ID entero positivo del usuario.
- **Query params**: Ninguno.
- **Body**: todos los campos son opcionales.
  | Campo | Tipo | Obligatorio | Restricciones |
  | --- | --- | :---: | --- |
  | `email` | `string` | No | Email válido y único. |
  | `role` | `UserRole` | No | `ADMIN` \| `INSTRUCTOR` \| `MEMBER`. |
  | `passwordHash` | `string \| null` | No | Hash de contraseña. |
  | `accountStatus` | `AccountStatus` | No | `PENDING_ACTIVATION` \| `ACTIVE` \| `SUSPENDED`. |
  | `isActive` | `boolean` | No | Habilita o deshabilita el acceso. |
- **Respuestas**:
  - **`200 OK`**: objeto `User` actualizado.
  - **`400 Bad Request`**: datos o `:id` inválidos.
  - **`404 Not Found`**: usuario no encontrado.
  - **`409 Conflict`**: el nuevo email ya pertenece a otro usuario.

---

#### `DELETE /api/users/:id`

- **Método y ruta**: `DELETE /api/users/:id`
- **Descripción**: Realiza la baja lógica (soft delete) de un usuario.
- **Autenticación / roles**: Requiere token. Rol: `ADMIN`.
- **Parámetros de ruta**:
  - `:id` (`number`): ID entero positivo del usuario.
- **Query params**: Ninguno.
- **Body**: Ninguno.
- **Respuestas**:
  - **`204 No Content`**: sin cuerpo.
  - **`400 Bad Request`**: `:id` inválido.
  - **`404 Not Found`**: usuario no encontrado.

---

### 4.4 Socios (`/api/members`)

#### `GET /api/members/me`

- **Método y ruta**: `GET /api/members/me`
- **Descripción**: Obtiene el perfil del socio autenticado actualmente.
- **Autenticación / roles**: Requiere token. Rol: `MEMBER`.
- **Parámetros de ruta**: Ninguno.
- **Query params**: Ninguno.
- **Body**: Ninguno.
- **Respuestas**:
  - **`200 OK`**:
    ```json
    {
      "id": 3,
      "name": "Juan",
      "surname": "Pérez",
      "phone": "3415551234",
      "docType": "DNI",
      "docNumber": "40123456",
      "birthDate": "1997-05-14T00:00:00.000Z",
      "status": "ACTIVE",
      "userId": 5,
      "email": "juan.perez@example.com",
      "createdAt": "2026-08-12T12:00:00.000Z",
      "updatedAt": "2026-10-01T15:30:00.000Z"
    }
    ```
  - **`404 Not Found`**:
    ```json
    {
      "statusCode": 404,
      "code": "NOT_FOUND",
      "message": "Socio no encontrado",
      "details": null
    }
    ```

---

#### `PATCH /api/members/me`

- **Método y ruta**: `PATCH /api/members/me`
- **Descripción**: Permite al socio autenticado actualizar sus propios datos personales (no puede modificar su `status` ni su plan).
- **Autenticación / roles**: Requiere token. Rol: `MEMBER`.
- **Parámetros de ruta**: Ninguno.
- **Query params**: Ninguno.
- **Body**: todos los campos son opcionales.
  | Campo | Tipo | Obligatorio | Restricciones |
  | --- | --- | :---: | --- |
  | `name` | `string` | No | 2 a 100 caracteres. |
  | `surname` | `string` | No | 2 a 100 caracteres. |
  | `phone` | `string \| null` | No | Solo dígitos, entre 7 y 15 caracteres (`/^\d{7,15}$/`). |
  | `docType` | `docType` | No | `DNI` \| `PASAPORTE`. |
  | `docNumber` | `string` | No | Exactamente 8 caracteres. Único por tipo de documento. |
  | `birthDate` | `string (ISO 8601)` | No | Fecha válida. |
  | `email` | `string` | No | Email válido y único. |
- **Respuestas**:
  - **`200 OK`**: objeto `Member` actualizado.
  - **`400 Bad Request`**: error de validación.
  - **`404 Not Found`**: socio no encontrado.
  - **`409 Conflict`**: el email o documento ya está registrado por otro socio.

---

#### `GET /api/members`

- **Método y ruta**: `GET /api/members`
- **Descripción**: Devuelve el listado paginado de socios activos (no eliminados lógicamente).
- **Autenticación / roles**: Requiere token. Roles: `ADMIN`, `INSTRUCTOR`.
- **Parámetros de ruta**: Ninguno.
- **Query params**:
  - `page` (`number`, opcional, default `1`): página (`>= 1`).
  - `limit` (`number`, opcional, default `10`): elementos por página (`1`–`100`).
- **Body**: Ninguno.
- **Respuestas**:
  - **`200 OK`**:
    ```json
    {
      "items": [
        {
          "id": 3,
          "name": "Juan",
          "surname": "Pérez",
          "phone": "3415551234",
          "docType": "DNI",
          "docNumber": "40123456",
          "birthDate": "1997-05-14T00:00:00.000Z",
          "status": "ACTIVE",
          "userId": 5,
          "email": "juan.perez@example.com",
          "createdAt": "2026-08-12T12:00:00.000Z",
          "updatedAt": "2026-10-01T15:30:00.000Z"
        }
      ],
      "total": 1,
      "page": 1,
      "limit": 10,
      "totalPages": 1
    }
    ```
  - **`400 Bad Request`**: parámetros de paginación inválidos.

---

#### `GET /api/members/with-membership`

- **Método y ruta**: `GET /api/members/with-membership`
- **Descripción**: Obtiene el listado paginado de socios incluyendo su membresía (con estado calculado `EXPIRED` si venció) y el plan asociado. Permite filtrar por estado de membresía.
- **Autenticación / roles**: Requiere token. Roles: `ADMIN`, `INSTRUCTOR`.
- **Parámetros de ruta**: Ninguno.
- **Query params**:
  - `page` (`number`, opcional, default `1`): página (`>= 1`).
  - `limit` (`number`, opcional, default `10`): elementos por página (`1`–`100`).
  - `membershipStatus` (`MembershipStatus`, opcional): filtra por `ACTIVE`, `EXPIRED` o `CANCELLED`.
- **Body**: Ninguno.
- **Respuestas**:
  - **`200 OK`**:
    ```json
    {
      "items": [
        {
          "id": 3,
          "name": "Juan",
          "surname": "Pérez",
          "phone": "3415551234",
          "docType": "DNI",
          "docNumber": "40123456",
          "birthDate": "1997-05-14T00:00:00.000Z",
          "status": "ACTIVE",
          "userId": 5,
          "email": "juan.perez@example.com",
          "createdAt": "2026-08-12T12:00:00.000Z",
          "updatedAt": "2026-10-01T15:30:00.000Z",
          "deletedAt": null,
          "membership": {
            "id": 2,
            "memberId": 3,
            "membershipPlanId": 1,
            "startDate": "2026-11-15T00:00:00.000Z",
            "endDate": "2026-12-15T00:00:00.000Z",
            "status": "ACTIVE",
            "lastExpirationNoticeSentAt": null,
            "createdAt": "2026-11-15T00:00:00.000Z",
            "updatedAt": "2026-11-15T00:00:00.000Z",
            "membershipPlan": {
              "id": 1,
              "name": "Plan Mensual Full",
              "description": "Acceso libre a musculación y clases",
              "price": 35000,
              "durationDays": 30,
              "createdAt": "2026-07-24T00:00:00.000Z",
              "updatedAt": "2026-07-24T00:00:00.000Z",
              "deletedAt": null
            }
          }
        }
      ],
      "total": 1,
      "page": 1,
      "limit": 10,
      "totalPages": 1
    }
    ```
  - **`400 Bad Request`**: valor inválido en `membershipStatus`, `page` o `limit`.

---

#### `GET /api/members/:id`

- **Método y ruta**: `GET /api/members/:id`
- **Descripción**: Obtiene el detalle de un socio por su ID.
- **Autenticación / roles**: Requiere token. Roles: `ADMIN`, `INSTRUCTOR`.
- **Parámetros de ruta**:
  - `:id` (`number`): ID entero positivo del socio.
- **Query params**: Ninguno.
- **Body**: Ninguno.
- **Respuestas**:
  - **`200 OK`**: objeto `Member` (misma estructura que `GET /api/members/me`).
  - **`400 Bad Request`**: `:id` inválido.
  - **`404 Not Found`**:
    ```json
    {
      "statusCode": 404,
      "code": "NOT_FOUND",
      "message": "Socio con ID 99 no encontrado",
      "details": null
    }
    ```

---

#### `POST /api/members`

- **Método y ruta**: `POST /api/members`
- **Descripción**: Crea atómicamente un nuevo socio, su cuenta de usuario (`PENDING_ACTIVATION` con contraseña provisoria), su membresía y —si se envía `payment`— su pago inicial. Si no se envía `payment`, la membresía se crea con un período de prueba gratuito de **5 días** (`FREE_TRIAL_DAYS`). Si el documento pertenece a un socio dado de baja o inactivo, devuelve `409` con código `INACTIVE_MEMBER_EXISTS` para habilitar el flujo de reactivación.
- **Autenticación / roles**: Requiere token. Rol: `ADMIN`.
- **Parámetros de ruta**: Ninguno.
- **Query params**: Ninguno.
- **Body**:
  | Campo | Tipo | Obligatorio | Restricciones |
  | --- | --- | :---: | --- |
  | `name` | `string` | Sí | 2 a 100 caracteres. |
  | `surname` | `string` | Sí | 2 a 100 caracteres. |
  | `email` | `string` | Sí | Email válido y único. |
  | `phone` | `string \| null` | No | Entre 7 y 15 dígitos (`/^\d{7,15}$/`). |
  | `docType` | `docType` | No | `DNI` (default) \| `PASAPORTE`. |
  | `docNumber` | `string` | Sí | Exactamente 8 caracteres. |
  | `birthDate` | `string (ISO 8601)` | Sí | Fecha válida. |
  | `status` | `Status` | No | `ACTIVE` (default) \| `INACTIVE`. |
  | `membershipPlanId` | `number` | Sí | Entero positivo (ID de un plan existente). |
  | `payment` | `object` | No | Pago inicial opcional. |
  | `payment.amount` | `number` | Sí (si `payment`) | Número mayor a `0`. |
  | `payment.method` | `PaymentMethod` | Sí (si `payment`) | `CREDIT_CARD` \| `DEBIT_CARD` \| `TRANSFER` \| `CASH` \| `MERCADO_PAGO` \| `OTHER`. |
  | `payment.paymentDate` | `string (ISO 8601)` | No | Fecha de pago (default: fecha actual). |
- **Respuestas**:
  - **`201 Created`**:
    ```json
    {
      "id": 15,
      "name": "Lucía",
      "surname": "Gómez",
      "phone": "3416009988",
      "docType": "DNI",
      "docNumber": "42987654",
      "birthDate": "2000-03-20T00:00:00.000Z",
      "status": "ACTIVE",
      "userId": 22,
      "email": "lucia.gomez@example.com",
      "createdAt": "2026-12-09T20:15:00.000Z",
      "updatedAt": "2026-12-09T20:15:00.000Z",
      "membership": {
        "id": 14,
        "memberId": 15,
        "membershipPlanId": 1,
        "startDate": "2026-12-09T20:15:00.000Z",
        "endDate": "2027-01-08T20:15:00.000Z",
        "status": "ACTIVE",
        "lastExpirationNoticeSentAt": null,
        "createdAt": "2026-12-09T20:15:00.000Z",
        "updatedAt": "2026-12-09T20:15:00.000Z"
      },
      "payment": {
        "id": 31,
        "amount": 35000,
        "method": "CASH",
        "status": "APPROVED",
        "externalReference": null,
        "gatewayOrderId": null,
        "gatewayPaymentId": null,
        "paymentDate": "2026-12-09T20:15:00.000Z",
        "periodStart": "2026-12-09T20:15:00.000Z",
        "periodEnd": "2027-01-08T20:15:00.000Z",
        "membershipId": 14,
        "createdAt": "2026-12-09T20:15:00.000Z",
        "updatedAt": "2026-12-09T20:15:00.000Z"
      }
    }
    ```
    *(Si no se envía `payment`, el campo `"payment"` será `null` y `endDate` será 5 días desde `startDate`.)*
  - **`400 Bad Request`**: error de validación Zod.
  - **`404 Not Found`**: plan de membresía inexistente (`Plan de membresía con ID X no encontrado`).
  - **`409 Conflict`** (socio dado de baja o inactivo con el mismo documento):
    ```json
    {
      "statusCode": 409,
      "code": "INACTIVE_MEMBER_EXISTS",
      "message": "El documento pertenece al socio dado de baja Lucía Gómez",
      "details": {
        "memberId": 15,
        "name": "Lucía",
        "surname": "Gómez",
        "docType": "DNI",
        "docNumber": "42987654",
        "reason": "SOFT_DELETED"
      }
    }
    ```
    *(También puede devolver `reason: "STATUS_INACTIVE"`, o `code: "CONFLICT"` si ya existe un socio activo con ese documento o si el email ya está en uso.)*

---

#### `PATCH /api/members/:id`

- **Método y ruta**: `PATCH /api/members/:id`
- **Descripción**: Actualiza parcialmente un socio. Si cambia `status` a `INACTIVE` (sin cambiar de plan), cancela automáticamente su membresía activa. Si se envía `membershipPlanId`, actualiza el plan y recalcula la vigencia (con duración del plan si viene `payment`, o 5 días de prueba si no).
- **Autenticación / roles**: Requiere token. Rol: `ADMIN`.
- **Parámetros de ruta**:
  - `:id` (`number`): ID entero positivo del socio.
- **Query params**: Ninguno.
- **Body**: todos los campos son opcionales (mismos campos y validaciones que `POST /api/members`).
- **Respuestas**:
  - **`200 OK`**: objeto `Member` actualizado.
  - **`400 Bad Request`**: error de validación.
  - **`404 Not Found`**: socio, plan o membresía del socio no encontrados.
  - **`409 Conflict`**: email o documento ya utilizados por otro socio.

---

#### `DELETE /api/members/:id`

- **Método y ruta**: `DELETE /api/members/:id`
- **Descripción**: Realiza la baja lógica (soft delete) atómica del socio, su membresía asociada y su cuenta de usuario.
- **Autenticación / roles**: Requiere token. Rol: `ADMIN`.
- **Parámetros de ruta**:
  - `:id` (`number`): ID entero positivo del socio.
- **Query params**: Ninguno.
- **Body**: Ninguno.
- **Respuestas**:
  - **`204 No Content`**: sin cuerpo.
  - **`400 Bad Request`**: `:id` inválido.
  - **`404 Not Found`**: socio no encontrado.

---

#### `PATCH /api/members/:id/reactivate`

- **Método y ruta**: `PATCH /api/members/:id/reactivate`
- **Descripción**: Reactiva un socio previamente dado de baja lógica (`deletedAt !== null`), preservando su `docType` y `docNumber` originales, reiniciando su usuario a `PENDING_ACTIVATION` (con contraseña provisoria) y reactivando o creando su membresía (y pago inicial opcional).
- **Autenticación / roles**: Requiere token. Rol: `ADMIN`.
- **Parámetros de ruta**:
  - `:id` (`number`): ID entero positivo del socio dado de baja.
- **Query params**: Ninguno.
- **Body**: mismo esquema obligatorio que `POST /api/members`.
- **Respuestas**:
  - **`200 OK`**: objeto `Member` con `membership` y `payment` (misma estructura que `POST /api/members`).
  - **`400 Bad Request`**: error de validación o el socio no está dado de baja (`El socio no se encuentra dado de baja`).
  - **`404 Not Found`**: socio o plan de membresía no encontrados.
  - **`409 Conflict`**: el email ingresado ya pertenece a otro usuario.

---

### 4.5 Instructores (`/api/instructors`)

#### `GET /api/instructors`

- **Método y ruta**: `GET /api/instructors`
- **Descripción**: Obtiene el listado paginado de instructores activos.
- **Autenticación / roles**: Requiere token. Rol: `ADMIN`.
- **Parámetros de ruta**: Ninguno.
- **Query params**:
  - `page` (`number`, opcional, default `1`): página (`>= 1`).
  - `limit` (`number`, opcional, default `10`): elementos por página (`1`–`100`).
- **Body**: Ninguno.
- **Respuestas**:
  - **`200 OK`**:
    ```json
    {
      "items": [
        {
          "id": 1,
          "name": "Gabriel",
          "surname": "Martínez",
          "phone": "3414445566",
          "docType": "DNI",
          "docNumber": "35111222",
          "joinDate": "2026-07-18T00:00:00.000Z",
          "userId": 2,
          "email": "gabrielmartinez@gmail.com",
          "createdAt": "2026-07-18T00:00:00.000Z",
          "updatedAt": "2026-09-21T10:00:00.000Z"
        }
      ],
      "total": 1,
      "page": 1,
      "limit": 10,
      "totalPages": 1
    }
    ```
  - **`400 Bad Request`**: parámetros de paginación inválidos.

---

#### `GET /api/instructors/me`

- **Método y ruta**: `GET /api/instructors/me`
- **Descripción**: Obtiene el perfil del instructor autenticado actualmente.
- **Autenticación / roles**: Requiere token. Rol: `INSTRUCTOR`.
- **Parámetros de ruta**: Ninguno.
- **Query params**: Ninguno.
- **Body**: Ninguno.
- **Respuestas**:
  - **`200 OK`**: objeto `Instructor` (misma estructura que los ítems de `GET /api/instructors`).
  - **`404 Not Found`**:
    ```json
    {
      "statusCode": 404,
      "code": "NOT_FOUND",
      "message": "Instructor no encontrado para el usuario actual",
      "details": null
    }
    ```

---

#### `GET /api/instructors/:id`

- **Método y ruta**: `GET /api/instructors/:id`
- **Descripción**: Obtiene un instructor por su ID.
- **Autenticación / roles**: Requiere token. Rol: `ADMIN`.
- **Parámetros de ruta**:
  - `:id` (`number`): ID entero positivo del instructor.
- **Query params**: Ninguno.
- **Body**: Ninguno.
- **Respuestas**:
  - **`200 OK`**: objeto `Instructor`.
  - **`400 Bad Request`**: `:id` inválido.
  - **`404 Not Found`**: `Instructor con ID X no encontrado`.

---

#### `POST /api/instructors`

- **Método y ruta**: `POST /api/instructors`
- **Descripción**: Crea atómicamente un nuevo instructor junto con su usuario (`PENDING_ACTIVATION` y contraseña temporal por defecto). Si el documento corresponde a un instructor dado de baja, responde `409` con `INACTIVE_INSTRUCTOR_EXISTS` para habilitar su reactivación.
- **Autenticación / roles**: Requiere token. Rol: `ADMIN`.
- **Parámetros de ruta**: Ninguno.
- **Query params**: Ninguno.
- **Body**:
  | Campo | Tipo | Obligatorio | Restricciones |
  | --- | --- | :---: | --- |
  | `name` | `string` | Sí | Nombre del instructor. |
  | `surname` | `string` | Sí | Apellido del instructor. |
  | `email` | `string` | Sí | Email válido y único. |
  | `phone` | `string \| null` | No | Teléfono de contacto. |
  | `docType` | `docType` | No | `DNI` (default) \| `PASAPORTE`. |
  | `docNumber` | `string` | Sí | Número de documento único por tipo. |
- **Respuestas**:
  - **`201 Created`**: objeto `Instructor` creado.
  - **`400 Bad Request`**: error de validación.
  - **`409 Conflict`**:
    ```json
    {
      "statusCode": 409,
      "code": "INACTIVE_INSTRUCTOR_EXISTS",
      "message": "El documento pertenece al profesor dado de baja Gabriel Martínez",
      "details": {
        "instructorId": 1,
        "name": "Gabriel",
        "surname": "Martínez",
        "docType": "DNI",
        "docNumber": "35111222"
      }
    }
    ```
    *(O `code: "CONFLICT"` si ya existe un profesor activo con ese documento o si el email ya está registrado.)*

---

#### `PATCH /api/instructors/:id` *(alias legacy: `PUT /api/instructors/:id`)*

- **Método y ruta**: `PATCH /api/instructors/:id` (también disponible como `PUT /api/instructors/:id` por compatibilidad).
- **Descripción**: Actualiza parcialmente los datos de un instructor y, si corresponde, el email de su cuenta de usuario asociada.
- **Autenticación / roles**: Requiere token. Rol: `ADMIN`.
- **Parámetros de ruta**:
  - `:id` (`number`): ID entero positivo del instructor.
- **Query params**: Ninguno.
- **Body**: todos los campos son opcionales (`name`, `surname`, `email`, `phone`, `docType`, `docNumber`).
- **Respuestas**:
  - **`200 OK`**: objeto `Instructor` actualizado.
  - **`400 Bad Request`**: error de validación.
  - **`404 Not Found`**: instructor no encontrado.
  - **`409 Conflict`**: email o documento ya registrados por otro instructor/usuario.

---

#### `DELETE /api/instructors/:id`

- **Método y ruta**: `DELETE /api/instructors/:id`
- **Descripción**: Realiza la baja lógica (soft delete) atómica del instructor y su usuario asociado.
- **Autenticación / roles**: Requiere token. Rol: `ADMIN`.
- **Parámetros de ruta**:
  - `:id` (`number`): ID entero positivo del instructor.
- **Query params**: Ninguno.
- **Body**: Ninguno.
- **Respuestas**:
  - **`204 No Content`**: sin cuerpo.
  - **`400 Bad Request`**: `:id` inválido.
  - **`404 Not Found`**: instructor no encontrado.

---

#### `PATCH /api/instructors/:id/reactivate`

- **Método y ruta**: `PATCH /api/instructors/:id/reactivate`
- **Descripción**: Reactiva un instructor dado de baja lógica (`deletedAt !== null`), preservando su `docType` y `docNumber` originales y reiniciando su cuenta a `PENDING_ACTIVATION`.
- **Autenticación / roles**: Requiere token. Rol: `ADMIN`.
- **Parámetros de ruta**:
  - `:id` (`number`): ID entero positivo del instructor dado de baja.
- **Query params**: Ninguno.
- **Body**: mismo esquema obligatorio que `POST /api/instructors`.
- **Respuestas**:
  - **`200 OK`**: objeto `Instructor` reactivado.
  - **`400 Bad Request`**: error de validación o el instructor ya está activo (`El profesor ya se encuentra activo en el sistema`).
  - **`404 Not Found`**: instructor no encontrado.
  - **`409 Conflict`**: email ya registrado por otro usuario.

---

### 4.6 Planes de membresía (`/api/membership-plans`)

#### `GET /api/membership-plans`

- **Método y ruta**: `GET /api/membership-plans`
- **Descripción**: Obtiene el listado paginado de planes de membresía disponibles.
- **Autenticación / roles**: Requiere token. Roles: `ADMIN`, `INSTRUCTOR`, `MEMBER`.
- **Parámetros de ruta**: Ninguno.
- **Query params**:
  - `page` (`number`, opcional, default `1`): página (`>= 1`).
  - `limit` (`number`, opcional, default `10`): elementos por página (`1`–`100`).
- **Body**: Ninguno.
- **Respuestas**:
  - **`200 OK`**:
    ```json
    {
      "items": [
        {
          "id": 1,
          "name": "Plan Mensual Full",
          "description": "Acceso libre a musculación y todas las clases grupales",
          "price": 35000,
          "durationDays": 30,
          "createdAt": "2026-07-24T00:00:00.000Z",
          "updatedAt": "2026-07-24T00:00:00.000Z"
        }
      ],
      "total": 1,
      "page": 1,
      "limit": 10,
      "totalPages": 1
    }
    ```
  - **`400 Bad Request`**: parámetros de paginación inválidos.

---

#### `GET /api/membership-plans/:id`

- **Método y ruta**: `GET /api/membership-plans/:id`
- **Descripción**: Obtiene un plan de membresía por su ID.
- **Autenticación / roles**: Requiere token. Roles: `ADMIN`, `INSTRUCTOR`, `MEMBER`.
- **Parámetros de ruta**:
  - `:id` (`number`): ID entero positivo del plan.
- **Query params**: Ninguno.
- **Body**: Ninguno.
- **Respuestas**:
  - **`200 OK`**: objeto `MembershipPlan`.
  - **`400 Bad Request`**: `:id` inválido.
  - **`404 Not Found`**: `Plan de membresía con ID X no encontrado`.

---

#### `POST /api/membership-plans`

- **Método y ruta**: `POST /api/membership-plans`
- **Descripción**: Crea un nuevo plan de membresía.
- **Autenticación / roles**: Requiere token. Rol: `ADMIN`.
- **Parámetros de ruta**: Ninguno.
- **Query params**: Ninguno.
- **Body**:
  | Campo | Tipo | Obligatorio | Restricciones |
  | --- | --- | :---: | --- |
  | `name` | `string` | Sí | 1 a 100 caracteres. |
  | `description` | `string \| null` | No | Máximo 500 caracteres. |
  | `price` | `number` | Sí | Mayor a `0`. |
  | `durationDays` | `number` | Sí | Entero mayor a `0`. |
- **Respuestas**:
  - **`201 Created`**:
    ```json
    {
      "id": 2,
      "name": "Plan Trimestral",
      "description": "3 meses con descuento",
      "price": 90000,
      "durationDays": 90,
      "createdAt": "2026-12-09T20:20:00.000Z",
      "updatedAt": "2026-12-09T20:20:00.000Z"
    }
    ```
  - **`400 Bad Request`**: error de validación Zod.

---

#### `PATCH /api/membership-plans/:id`

- **Método y ruta**: `PATCH /api/membership-plans/:id`
- **Descripción**: Actualiza parcialmente un plan de membresía existente.
- **Autenticación / roles**: Requiere token. Rol: `ADMIN`.
- **Parámetros de ruta**:
  - `:id` (`number`): ID entero positivo del plan.
- **Query params**: Ninguno.
- **Body**: todos los campos son opcionales (`name`, `description`, `price`, `durationDays`), con las mismas restricciones de `POST /api/membership-plans`.
- **Respuestas**:
  - **`200 OK`**: objeto `MembershipPlan` actualizado.
  - **`400 Bad Request`**: error de validación.
  - **`404 Not Found`**: plan no encontrado.

---

#### `DELETE /api/membership-plans/:id`

- **Método y ruta**: `DELETE /api/membership-plans/:id`
- **Descripción**: Realiza la baja lógica de un plan de membresía.
- **Autenticación / roles**: Requiere token. Rol: `ADMIN`.
- **Parámetros de ruta**:
  - `:id` (`number`): ID entero positivo del plan.
- **Query params**: Ninguno.
- **Body**: Ninguno.
- **Respuestas**:
  - **`204 No Content`**: sin cuerpo.
  - **`400 Bad Request`**: `:id` inválido.
  - **`404 Not Found`**: plan no encontrado.

---

### 4.7 Membresías (`/api/memberships`)

> **Estado calculado dinámicamente**: cuando una membresía tiene `status: "ACTIVE"` en base de datos pero su `endDate` ya pasó (`endDate < now`), las respuestas de la API devuelven `"status": "EXPIRED"`.

#### `GET /api/memberships`

- **Método y ruta**: `GET /api/memberships`
- **Descripción**: Obtiene el listado paginado de todas las membresías activas (no eliminadas).
- **Autenticación / roles**: Requiere token. Rol: `ADMIN`.
- **Parámetros de ruta**: Ninguno.
- **Query params**:
  - `page` (`number`, opcional, default `1`): página (`>= 1`).
  - `limit` (`number`, opcional, default `10`): elementos por página (`1`–`100`).
- **Body**: Ninguno.
- **Respuestas**:
  - **`200 OK`**:
    ```json
    {
      "items": [
        {
          "id": 2,
          "memberId": 3,
          "membershipPlanId": 1,
          "startDate": "2026-11-15T00:00:00.000Z",
          "endDate": "2026-12-15T00:00:00.000Z",
          "status": "ACTIVE",
          "lastExpirationNoticeSentAt": null,
          "createdAt": "2026-11-15T00:00:00.000Z",
          "updatedAt": "2026-11-15T00:00:00.000Z"
        }
      ],
      "total": 1,
      "page": 1,
      "limit": 10,
      "totalPages": 1
    }
    ```
  - **`400 Bad Request`**: parámetros de paginación inválidos.

---

#### `GET /api/memberships/me`

- **Método y ruta**: `GET /api/memberships/me`
- **Descripción**: Obtiene la membresía vinculada al socio autenticado.
- **Autenticación / roles**: Requiere token. Rol: `MEMBER`.
- **Parámetros de ruta**: Ninguno.
- **Query params**: Ninguno.
- **Body**: Ninguno.
- **Respuestas**:
  - **`200 OK`**: objeto `Membership`.
  - **`404 Not Found`**:
    ```json
    {
      "statusCode": 404,
      "code": "NOT_FOUND",
      "message": "Membresía no encontrada para el socio autenticado",
      "details": null
    }
    ```

---

#### `GET /api/memberships/member/:memberId`

- **Método y ruta**: `GET /api/memberships/member/:memberId`
- **Descripción**: Obtiene la membresía asociada a un socio específico.
- **Autenticación / roles**: Requiere token. Rol: `ADMIN`.
- **Parámetros de ruta**:
  - `:memberId` (`number`): ID entero positivo del socio.
- **Query params**: Ninguno.
- **Body**: Ninguno.
- **Respuestas**:
  - **`200 OK`**: objeto `Membership`.
  - **`400 Bad Request`**: `:memberId` inválido.
  - **`404 Not Found`**: `Membresía para el miembro con ID X no encontrada`.

---

#### `GET /api/memberships/:id`

- **Método y ruta**: `GET /api/memberships/:id`
- **Descripción**: Obtiene una membresía por su ID.
- **Autenticación / roles**: Requiere token. Rol: `ADMIN`.
- **Parámetros de ruta**:
  - `:id` (`number`): ID entero positivo de la membresía.
- **Query params**: Ninguno.
- **Body**: Ninguno.
- **Respuestas**:
  - **`200 OK`**: objeto `Membership`.
  - **`400 Bad Request`**: `:id` inválido.
  - **`404 Not Found`**: `Membresía con ID X no encontrada`.

---

#### `POST /api/memberships`

- **Método y ruta**: `POST /api/memberships`
- **Descripción**: Crea una membresía para un socio (relación 1:1 con `Member`).
- **Autenticación / roles**: Requiere token. Rol: `ADMIN`.
- **Parámetros de ruta**: Ninguno.
- **Query params**: Ninguno.
- **Body**:
  | Campo | Tipo | Obligatorio | Restricciones |
  | --- | --- | :---: | --- |
  | `memberId` | `number` | Sí | Entero mayor a `0`. Debe ser único (un socio tiene una sola membresía). |
  | `membershipPlanId` | `number` | Sí | Entero mayor a `0`. |
  | `startDate` | `string (ISO 8601)` | Sí | Fecha válida. |
  | `endDate` | `string (ISO 8601)` | Sí | Fecha válida. |
  | `status` | `MembershipStatus` | No | `ACTIVE` (default) \| `CANCELLED` \| `EXPIRED`. |
- **Respuestas**:
  - **`201 Created`**: objeto `Membership` creado.
  - **`400 Bad Request`**: error de validación.
  - **`409 Conflict`**: el socio ya posee membresía (`P2002`) o referencia inexistente (`P2003`).

---

#### `PATCH /api/memberships/:id`

- **Método y ruta**: `PATCH /api/memberships/:id`
- **Descripción**: Actualiza una membresía. Reglas de negocio destacadas:
  - Si cambia `membershipPlanId` sin enviar `startDate`/`endDate`, recalcula la vigencia desde hoy por 5 días (`FREE_TRIAL_DAYS`), activa la membresía y reinicia `lastExpirationNoticeSentAt`.
  - Si `status` se actualiza a `CANCELLED`, el socio asociado pasa automáticamente a `status: "INACTIVE"`.
  - Si `status` se actualiza a `ACTIVE`, el socio asociado pasa automáticamente a `status: "ACTIVE"`.
- **Autenticación / roles**: Requiere token. Rol: `ADMIN`.
- **Parámetros de ruta**:
  - `:id` (`number`): ID entero positivo de la membresía.
- **Query params**: Ninguno.
- **Body**: al menos uno de los campos debe estar presente.
  | Campo | Tipo | Obligatorio | Restricciones |
  | --- | --- | :---: | --- |
  | `memberId` | `number` | No | Entero mayor a `0`. |
  | `membershipPlanId` | `number` | No | Entero mayor a `0`. |
  | `startDate` | `string (ISO 8601)` | No | Fecha válida. |
  | `endDate` | `string (ISO 8601)` | No | Fecha válida. |
  | `status` | `MembershipStatus` | No | `ACTIVE` \| `CANCELLED` \| `EXPIRED`. |
- **Respuestas**:
  - **`200 OK`**: objeto `Membership` actualizado.
  - **`400 Bad Request`**: body vacío (`Se debe proporcionar al menos un campo para actualizar`) o error de validación.
  - **`404 Not Found`**: membresía o nuevo plan no encontrados.

---

#### `DELETE /api/memberships/:id`

- **Método y ruta**: `DELETE /api/memberships/:id`
- **Descripción**: Realiza la baja lógica de una membresía.
- **Autenticación / roles**: Requiere token. Rol: `ADMIN`.
- **Parámetros de ruta**:
  - `:id` (`number`): ID entero positivo de la membresía.
- **Query params**: Ninguno.
- **Body**: Ninguno.
- **Respuestas**:
  - **`204 No Content`**: sin cuerpo.
  - **`400 Bad Request`**: `:id` inválido.
  - **`404 Not Found`**: membresía no encontrada.

---

#### `POST /api/memberships/:id/send-expiration-notice`

- **Método y ruta**: `POST /api/memberships/:id/send-expiration-notice`
- **Descripción**: Envía un correo electrónico individual de recordatorio de vencimiento al socio titular de la membresía. Solo procede si el socio está activo, la membresía no está cancelada, vence dentro de los próximos 5 días (o ya venció) y no recibió un recordatorio en las últimas 48 horas.
- **Autenticación / roles**: Requiere token. Rol: `ADMIN`.
- **Parámetros de ruta**:
  - `:id` (`number`): ID entero positivo de la membresía.
- **Query params**: Ninguno.
- **Body**: Ninguno.
- **Respuestas**:
  - **`200 OK`**:
    ```json
    {
      "membershipId": 2,
      "memberName": "Juan Pérez",
      "email": "juan.perez@example.com",
      "sentAt": "2026-12-09T20:25:00.000Z",
      "simulated": false
    }
    ```
    *(Si SMTP no está configurado, `"simulated": true`.)*
  - **`400 Bad Request`**: membresía cancelada, socio inactivo, email faltante o vencimiento fuera de la ventana de 5 días.
  - **`404 Not Found`**: membresía no encontrada.
  - **`409 Conflict`**:
    ```json
    {
      "statusCode": 409,
      "code": "CONFLICT",
      "message": "Ya se envió un recordatorio a este socio en las últimas 48 horas",
      "details": null
    }
    ```

---

#### `POST /api/memberships/send-batch-expiration-notices`

- **Método y ruta**: `POST /api/memberships/send-batch-expiration-notices`
- **Descripción**: Envía recordatorios de vencimiento en lote por correo electrónico. Si se omite `memberIds`, busca automáticamente todas las membresías elegibles que vencen entre hoy y `daysAhead` días. Si se envía `memberIds`, procesa solo los socios seleccionados que cumplan elegibilidad. Respeta el cooldown de 48 horas por socio.
- **Autenticación / roles**: Requiere token. Rol: `ADMIN`.
- **Parámetros de ruta**: Ninguno.
- **Query params**: Ninguno.
- **Body**: opcional (si se omite, usa `{ "daysAhead": 5 }`).
  | Campo | Tipo | Obligatorio | Restricciones |
  | --- | --- | :---: | --- |
  | `daysAhead` | `number` | No | Entero entre `1` y `30`. Default: `5`. |
  | `memberIds` | `number[]` | No | Lista de IDs de socio (enteros positivos). Mínimo `1`, máximo `200`. |
- **Respuestas**:
  - **`200 OK`**:
    ```json
    {
      "totalFound": 8,
      "sent": 5,
      "skipped": 2,
      "ineligible": 1,
      "errors": [],
      "simulated": false
    }
    ```
  - **`400 Bad Request`**: error de validación en `daysAhead` o `memberIds`.

---

#### `GET /api/memberships/:membershipId/payments`

- **Método y ruta**: `GET /api/memberships/:membershipId/payments`
- **Descripción**: Lista de forma paginada los pagos registrados para una membresía específica (ruta anidada sobre `paymentRouter`).
- **Autenticación / roles**: Requiere token. Rol: `ADMIN`.
- **Parámetros de ruta**:
  - `:membershipId` (`number`): ID entero positivo de la membresía.
- **Query params**:
  - `page` (`number`, opcional, default `1`): página (`>= 1`).
  - `limit` (`number`, opcional, default `10`): elementos por página.
- **Body**: Ninguno.
- **Respuestas**:
  - **`200 OK`**: respuesta paginada de objetos `Payment` (ver `GET /api/payments`).
  - **`404 Not Found`**: `Membresía con ID X no encontrada`.

---

#### `POST /api/memberships/:membershipId/payments`

- **Método y ruta**: `POST /api/memberships/:membershipId/payments`
- **Descripción**: Registra un pago para la membresía indicada en la ruta. Si el pago queda en estado `APPROVED` (default), extiende automáticamente el `endDate` de la membresía al `periodEnd` del pago y la marca como `ACTIVE`.
- **Autenticación / roles**: Requiere token. Rol: `ADMIN`.
- **Parámetros de ruta**:
  - `:membershipId` (`number`): ID entero positivo de la membresía.
- **Query params**: Ninguno.
- **Body**:
  | Campo | Tipo | Obligatorio | Restricciones |
  | --- | --- | :---: | --- |
  | `amount` | `number` | Sí | Mayor a `0`. |
  | `method` | `PaymentMethod` | Sí | `CREDIT_CARD` \| `DEBIT_CARD` \| `TRANSFER` \| `CASH` \| `MERCADO_PAGO` \| `OTHER`. |
  | `periodStart` | `string (ISO 8601)` | Sí | Fecha válida de inicio del período abonado. |
  | `periodEnd` | `string (ISO 8601)` | Sí | Fecha válida de fin del período abonado. |
  | `paymentDate` | `string (ISO 8601)` | No | Fecha del pago (default: fecha actual). |
- **Respuestas**:
  - **`201 Created`**: objeto `Payment` creado (ver `POST /api/payments`).
  - **`400 Bad Request`**: error de validación Zod.
  - **`404 Not Found`**: membresía no encontrada.

---

### 4.8 Pagos (`/api/payments`)

#### `GET /api/payments`

- **Método y ruta**: `GET /api/payments`
- **Descripción**: Lista todos los pagos de forma paginada, con filtro opcional por `membershipId`.
- **Autenticación / roles**: Requiere token. Rol: `ADMIN`.
- **Parámetros de ruta**: Ninguno.
- **Query params**:
  - `page` (`number`, opcional, default `1`): página (`>= 1`).
  - `limit` (`number`, opcional, default `10`): elementos por página (`1`–`100`).
  - `membershipId` (`number`, opcional): filtra los pagos de una membresía específica (entero positivo).
- **Body**: Ninguno.
- **Respuestas**:
  - **`200 OK`**:
    ```json
    {
      "items": [
        {
          "id": 31,
          "amount": 35000,
          "method": "CASH",
          "status": "APPROVED",
          "externalReference": null,
          "gatewayOrderId": null,
          "gatewayPaymentId": null,
          "paymentDate": "2026-12-09T20:15:00.000Z",
          "periodStart": "2026-12-09T20:15:00.000Z",
          "periodEnd": "2027-01-08T20:15:00.000Z",
          "membershipId": 14,
          "createdAt": "2026-12-09T20:15:00.000Z",
          "updatedAt": "2026-12-09T20:15:00.000Z"
        }
      ],
      "total": 1,
      "page": 1,
      "limit": 10,
      "totalPages": 1
    }
    ```
  - **`400 Bad Request`**: query params inválidos.
  - **`404 Not Found`**: si se envió `membershipId` y la membresía no existe.

---

#### `GET /api/payments/me`

- **Método y ruta**: `GET /api/payments/me`
- **Descripción**: Obtiene el historial completo de pagos del socio autenticado.
- **Autenticación / roles**: Requiere token. Rol: `MEMBER`.
- **Parámetros de ruta**: Ninguno.
- **Query params**: Ninguno.
- **Body**: Ninguno.
- **Respuestas**:
  - **`200 OK`**: array JSON de objetos `Payment`.
    ```json
    [
      {
        "id": 31,
        "amount": 35000,
        "method": "MERCADO_PAGO",
        "status": "APPROVED",
        "externalReference": "PAY_MEM_2_1765310000000",
        "gatewayOrderId": "ORD01J...",
        "gatewayPaymentId": "PAY01J...",
        "paymentDate": "2026-12-09T20:15:00.000Z",
        "periodStart": "2026-12-15T00:00:00.000Z",
        "periodEnd": "2027-01-14T00:00:00.000Z",
        "membershipId": 2,
        "createdAt": "2026-12-09T20:10:00.000Z",
        "updatedAt": "2026-12-09T20:15:00.000Z"
      }
    ]
    ```

---

#### `GET /api/payments/me/:id/status`

- **Método y ruta**: `GET /api/payments/me/:id/status`
- **Descripción**: Consulta el estado actualizado de un pago propio del socio autenticado. Si el pago figura en estado `PENDING` y posee `gatewayOrderId`, consulta automáticamente la orden en Mercado Pago para sincronizar su estado (y acreditar la membresía si ya fue aprobada) antes de responder.
- **Autenticación / roles**: Requiere token. Rol: `MEMBER`.
- **Parámetros de ruta**:
  - `:id` (`number`): ID entero positivo del pago.
- **Query params**: Ninguno.
- **Body**: Ninguno.
- **Respuestas**:
  - **`200 OK`**: objeto `Payment` actualizado.
  - **`400 Bad Request`**: `:id` inválido.
  - **`404 Not Found`**: el pago no existe o no pertenece al socio autenticado.

---

#### `GET /api/payments/:id`

- **Método y ruta**: `GET /api/payments/:id`
- **Descripción**: Obtiene un pago por su ID.
- **Autenticación / roles**: Requiere token. Rol: `ADMIN`.
- **Parámetros de ruta**:
  - `:id` (`number`): ID entero positivo del pago.
- **Query params**: Ninguno.
- **Body**: Ninguno.
- **Respuestas**:
  - **`200 OK`**: objeto `Payment`.
  - **`400 Bad Request`**: `:id` inválido.
  - **`404 Not Found`**: `Pago con ID X no encontrado`.

---

#### `POST /api/payments`

- **Método y ruta**: `POST /api/payments`
- **Descripción**: Registra un pago manual para una membresía y actualiza el `endDate` y estado (`ACTIVE`) de la membresía de forma atómica.
- **Autenticación / roles**: Requiere token. Rol: `ADMIN`.
- **Parámetros de ruta**: Ninguno.
- **Query params**: Ninguno.
- **Body**:
  | Campo | Tipo | Obligatorio | Restricciones |
  | --- | --- | :---: | --- |
  | `membershipId` | `number` | Sí | Entero mayor a `0`. |
  | `amount` | `number` | Sí | Mayor a `0`. |
  | `method` | `PaymentMethod` | Sí | `CREDIT_CARD` \| `DEBIT_CARD` \| `TRANSFER` \| `CASH` \| `MERCADO_PAGO` \| `OTHER`. |
  | `periodStart` | `string (ISO 8601)` | Sí | Fecha válida. |
  | `periodEnd` | `string (ISO 8601)` | Sí | Fecha válida. |
  | `paymentDate` | `string (ISO 8601)` | No | Fecha del pago (default: fecha actual). |
- **Respuestas**:
  - **`201 Created`**: objeto `Payment` creado.
  - **`400 Bad Request`**: error de validación Zod.
  - **`404 Not Found`**: membresía no encontrada.

---

#### `PATCH /api/payments/:id`

- **Método y ruta**: `PATCH /api/payments/:id`
- **Descripción**: Actualiza parcialmente un pago. Si el pago está `APPROVED` y se modifica `periodEnd` o `membershipId`, re-sincroniza el vencimiento de la membresía correspondiente.
- **Autenticación / roles**: Requiere token. Rol: `ADMIN`.
- **Parámetros de ruta**:
  - `:id` (`number`): ID entero positivo del pago.
- **Query params**: Ninguno.
- **Body**: todos los campos son opcionales (`membershipId`, `amount`, `method`, `periodStart`, `periodEnd`, `paymentDate`).
- **Respuestas**:
  - **`200 OK`**: objeto `Payment` actualizado.
  - **`400 Bad Request`**: error de validación.
  - **`404 Not Found`**: pago o nueva membresía no encontrados.

---

#### `DELETE /api/payments/:id`

- **Método y ruta**: `DELETE /api/payments/:id`
- **Descripción**: Realiza la baja lógica de un pago.
- **Autenticación / roles**: Requiere token. Rol: `ADMIN`.
- **Parámetros de ruta**:
  - `:id` (`number`): ID entero positivo del pago.
- **Query params**: Ninguno.
- **Body**: Ninguno.
- **Respuestas**:
  - **`204 No Content`**: sin cuerpo.
  - **`400 Bad Request`**: `:id` inválido.
  - **`404 Not Found`**: pago no encontrado.

---

#### `POST /api/payments/checkout-order`

- **Método y ruta**: `POST /api/payments/checkout-order`
- **Descripción**: Inicia una orden de pago online mediante **Mercado Pago Checkout Pro (Orders API)** para renovar el plan de membresía actual del socio autenticado. Crea un registro `Payment` en estado `PENDING` y devuelve la URL de checkout. Si la membresía sigue activa, el período renovado inicia desde su fecha de vencimiento actual; si está vencida, desde el momento actual.
- **Autenticación / roles**: Requiere token. Rol: `MEMBER`. Sujeto a `checkoutLimiter` en producción (`20` req / 15 min).
- **Parámetros de ruta**: Ninguno.
- **Query params**: Ninguno.
- **Body**:
  | Campo | Tipo | Obligatorio | Restricciones |
  | --- | --- | :---: | --- |
  | `membershipPlanId` | `number` | Sí | Entero mayor a `0`. Debe coincidir con el `membershipPlanId` actual del socio. |
- **Respuestas**:
  - **`201 Created`**:
    ```json
    {
      "checkoutUrl": "https://www.mercadopago.com.ar/checkout/v1/redirect?pref_id=...",
      "orderId": "ORD01J9X7K2M4N8P0Q",
      "externalReference": "PAY_MEM_2_1765310000000",
      "paymentId": 45
    }
    ```
  - **`400 Bad Request`**: error de validación o intento de renovar un plan distinto al actual:
    ```json
    {
      "statusCode": 400,
      "code": "BAD_REQUEST",
      "message": "Solo podés renovar tu plan de membresía actual. Para cambiar de plan, contactá a un administrador.",
      "details": null
    }
    ```
  - **`404 Not Found`**: perfil de socio, membresía o plan no encontrados.
  - **`429 Too Many Requests`**: límite de solicitudes de pago excedido en producción.
  - **`500 Internal Server Error`**: fallo al comunicarse con Mercado Pago.

---

#### `POST /api/payments/webhook`

- **Método y ruta**: `POST /api/payments/webhook`
- **Descripción**: Recibe notificaciones webhook de Mercado Pago para órdenes (`topic`/`type`: `order`, `orders` u `orders_v2`). Verifica criptográficamente la firma HMAC con `MERCADO_PAGO_WEBHOOK_SECRET`, consulta el estado real de la orden en Mercado Pago y, de forma idempotente y transaccional (con bloqueo pesimista de la membresía), actualiza el pago (`APPROVED`, `CANCELLED` o `REJECTED`) y extiende la vigencia de la membresía si corresponde.
- **Autenticación / roles**: Público (sin JWT). Validado mediante encabezados `x-signature` y `x-request-id` de Mercado Pago.
- **Parámetros de ruta**: Ninguno.
- **Query params** *(Mercado Pago puede enviar los datos por query o body)*:
  - `data.id` (`string`, opcional si viene en body): ID de la orden en Mercado Pago.
  - `type` o `topic` (`string`, opcional si viene en body): tipo de evento (`order`, `orders`, `orders_v2`).
- **Body**:
  ```json
  {
    "type": "order",
    "data": {
      "id": "ORD01J9X7K2M4N8P0Q"
    }
  }
  ```
- **Respuestas**:
  - **`200 OK`**: cuerpo vacío (notificación procesada o ignorada por tópico no aplicable / ya procesada).
  - **`401 Unauthorized`** (firma inválida o `MERCADO_PAGO_WEBHOOK_SECRET` no configurado):
    ```json
    {
      "error": "Invalid webhook signature"
    }
    ```
  - **`500 Internal Server Error`**: error al consultar la orden en la API de Mercado Pago.

---

### 4.9 Tipos / Horarios de clase (`/api/classSchedules`)

#### `GET /api/classSchedules`

- **Método y ruta**: `GET /api/classSchedules`
- **Descripción**: Obtiene el listado paginado de tipos de clase (plantillas con categoría, cupo máximo y duración).
- **Autenticación / roles**: Requiere token. Roles: `ADMIN`, `INSTRUCTOR`, `MEMBER`.
- **Parámetros de ruta**: Ninguno.
- **Query params**:
  - `page` (`number`, opcional, default `1`): página (`>= 1`).
  - `limit` (`number`, opcional, default `10`): elementos por página (`1`–`100`).
- **Body**: Ninguno.
- **Respuestas**:
  - **`200 OK`**:
    ```json
    {
      "items": [
        {
          "id": 1,
          "name": "Spinning Intensivo",
          "description": "Entrenamiento cardiovascular en bicicleta fija",
          "category": "SPINNING",
          "maxCapacity": 20,
          "durationMinutes": 45,
          "createdAt": "2026-08-15T10:00:00.000Z",
          "updatedAt": "2026-08-15T10:00:00.000Z"
        }
      ],
      "total": 1,
      "page": 1,
      "limit": 10,
      "totalPages": 1
    }
    ```
  - **`400 Bad Request`**: parámetros de paginación inválidos.

---

#### `GET /api/classSchedules/:id`

- **Método y ruta**: `GET /api/classSchedules/:id`
- **Descripción**: Obtiene un tipo de clase por su ID.
- **Autenticación / roles**: Requiere token. Roles: `ADMIN`, `INSTRUCTOR`, `MEMBER`.
- **Parámetros de ruta**:
  - `:id` (`number`): ID entero positivo del tipo de clase.
- **Query params**: Ninguno.
- **Body**: Ninguno.
- **Respuestas**:
  - **`200 OK`**: objeto `ClassSchedule`.
  - **`400 Bad Request`**: `:id` inválido.
  - **`404 Not Found`**: `Tipo de clase con ID X no encontrado`.

---

#### `GET /api/classSchedules/category/:category`

- **Método y ruta**: `GET /api/classSchedules/category/:category`
- **Descripción**: Obtiene todos los tipos de clase filtrados por categoría.
- **Autenticación / roles**: Requiere token. Roles: `ADMIN`, `INSTRUCTOR`, `MEMBER`.
- **Parámetros de ruta**:
  - `:category` (`ClassCategory`): `CARDIO` \| `CROSSFIT` \| `DANCE` \| `FUNCTIONAL` \| `HIIT` \| `OTHER` \| `PILATES` \| `SPINNING` \| `STRETCHING` \| `YOGA`.
- **Query params**: Ninguno.
- **Body**: Ninguno.
- **Respuestas**:
  - **`200 OK`**: array JSON de objetos `ClassSchedule`.
  - **`400 Bad Request`**: categoría fuera del enum `ClassCategory`.

---

#### `POST /api/classSchedules`

- **Método y ruta**: `POST /api/classSchedules`
- **Descripción**: Crea un nuevo tipo de clase.
- **Autenticación / roles**: Requiere token. Rol: `ADMIN`.
- **Parámetros de ruta**: Ninguno.
- **Query params**: Ninguno.
- **Body**:
  | Campo | Tipo | Obligatorio | Restricciones |
  | --- | --- | :---: | --- |
  | `name` | `string` | Sí | Nombre del tipo de clase. |
  | `description` | `string \| null` | No | Descripción opcional. |
  | `category` | `ClassCategory` | Sí | Valor del enum `ClassCategory`. |
  | `maxCapacity` | `number` | Sí | Entero `>= 1`. |
  | `durationMinutes` | `number` | Sí | Entero `>= 1`. |
- **Respuestas**:
  - **`201 Created`**: objeto `ClassSchedule` creado.
  - **`400 Bad Request`**: error de validación Zod.

---

#### `PUT /api/classSchedules/:id`

- **Método y ruta**: `PUT /api/classSchedules/:id`
- **Descripción**: Actualiza los campos de un tipo de clase existente (admite actualización parcial).
- **Autenticación / roles**: Requiere token. Rol: `ADMIN`.
- **Parámetros de ruta**:
  - `:id` (`number`): ID entero positivo del tipo de clase.
- **Query params**: Ninguno.
- **Body**: todos los campos son opcionales (`name`, `description`, `category`, `maxCapacity`, `durationMinutes`).
- **Respuestas**:
  - **`200 OK`**: objeto `ClassSchedule` actualizado.
  - **`400 Bad Request`**: error de validación.
  - **`404 Not Found`**: tipo de clase no encontrado.

---

#### `DELETE /api/classSchedules/:id`

- **Método y ruta**: `DELETE /api/classSchedules/:id`
- **Descripción**: Realiza la baja lógica de un tipo de clase siempre que no tenga sesiones de clase asociadas.
- **Autenticación / roles**: Requiere token. Rol: `ADMIN`.
- **Parámetros de ruta**:
  - `:id` (`number`): ID entero positivo del tipo de clase.
- **Query params**: Ninguno.
- **Body**: Ninguno.
- **Respuestas**:
  - **`204 No Content`**: sin cuerpo.
  - **`400 Bad Request`**: `:id` inválido o el tipo de clase ya tiene sesiones asociadas:
    ```json
    {
      "statusCode": 400,
      "code": "BAD_REQUEST",
      "message": "No se puede eliminar un tipo de clase que ya tiene sesiones asociadas.",
      "details": null
    }
    ```
  - **`404 Not Found`**: tipo de clase no encontrado.

---

### 4.10 Sesiones de clase (`/api/classSessions`)

> **Alcance de recurrencia (`scope`)**: las sesiones creadas con recurrencia semanal comparten un `recurrenceId`. Las operaciones de consulta de impacto, edición, cancelación y eliminación admiten `scope` con estilo Google Calendar:
> - `"this"` *(default)*: afecta solo a la sesión indicada.
> - `"following"`: afecta a la sesión indicada y a todas las sesiones futuras de la misma serie (en `PUT` bifurca la serie).
> - `"all"`: afecta a todas las sesiones de la serie.

#### `GET /api/classSessions`

- **Método y ruta**: `GET /api/classSessions`
- **Descripción**: Lista sesiones de clase de forma paginada, con filtros opcionales por fecha puntual o rango de fechas. Cada sesión incluye `endTime` calculado automáticamente a partir de `startTime` y `classSchedule.durationMinutes`, junto con las relaciones `classSchedule`, `instructor` y `recurrence`.
- **Autenticación / roles**: Requiere token. Roles: `ADMIN`, `INSTRUCTOR`, `MEMBER`.
- **Parámetros de ruta**: Ninguno.
- **Query params**:
  - `page` (`number`, opcional, default `1`): página (`>= 1`).
  - `limit` (`number`, opcional, default `500`): elementos por página (`1`–`1000`).
  - `date` (`string`, opcional): fecha exacta en formato `YYYY-MM-DD`.
  - `startDate` (`string`, opcional): fecha inicio del rango en formato `YYYY-MM-DD`.
  - `endDate` (`string`, opcional): fecha fin del rango en formato `YYYY-MM-DD`.
- **Body**: Ninguno.
- **Respuestas**:
  - **`200 OK`**:
    ```json
    {
      "items": [
        {
          "id": 10,
          "classScheduleId": 1,
          "instructorId": 1,
          "recurrenceId": 3,
          "date": "2026-12-10T00:00:00.000Z",
          "startTime": "09:00",
          "endTime": "09:45",
          "remainingCapacity": 18,
          "status": "SCHEDULED",
          "createdAt": "2026-12-01T10:00:00.000Z",
          "updatedAt": "2026-12-05T14:20:00.000Z",
          "classSchedule": {
            "id": 1,
            "name": "Spinning Intensivo",
            "category": "SPINNING",
            "maxCapacity": 20,
            "durationMinutes": 45
          },
          "instructor": {
            "id": 1,
            "name": "Gabriel",
            "surname": "Martínez"
          },
          "recurrence": {
            "id": 3,
            "daysOfWeek": "1,3,5",
            "startDate": "2026-12-01T00:00:00.000Z",
            "endDate": "2026-12-31T00:00:00.000Z"
          }
        }
      ],
      "total": 1,
      "page": 1,
      "limit": 500,
      "totalPages": 1
    }
    ```
  - **`400 Bad Request`**: formato de fecha distinto de `YYYY-MM-DD` o paginación inválida.

---

#### `GET /api/classSessions/me`

- **Método y ruta**: `GET /api/classSessions/me`
- **Descripción**: Obtiene todas las sesiones de clase asignadas al instructor autenticado.
- **Autenticación / roles**: Requiere token. Rol: `INSTRUCTOR`.
- **Parámetros de ruta**: Ninguno.
- **Query params**: Ninguno.
- **Body**: Ninguno.
- **Respuestas**:
  - **`200 OK`**: array JSON de objetos `ClassSession`.
  - **`404 Not Found`**: `Instructor no encontrado para la clase actual`.

---

#### `GET /api/classSessions/:id`

- **Método y ruta**: `GET /api/classSessions/:id`
- **Descripción**: Obtiene el detalle de una sesión de clase por su ID.
- **Autenticación / roles**: Requiere token. Roles: `ADMIN`, `INSTRUCTOR`, `MEMBER`.
- **Parámetros de ruta**:
  - `:id` (`number`): ID entero positivo de la sesión.
- **Query params**: Ninguno.
- **Body**: Ninguno.
- **Respuestas**:
  - **`200 OK`**: objeto `ClassSession`.
  - **`400 Bad Request`**: `:id` inválido.
  - **`404 Not Found`**: `Sesión de clase con ID X no encontrada`.

---

#### `GET /api/classSessions/instructor/:instructorId`

- **Método y ruta**: `GET /api/classSessions/instructor/:instructorId`
- **Descripción**: Obtiene todas las sesiones asignadas a un instructor específico.
- **Autenticación / roles**: Requiere token. Rol: `ADMIN`.
- **Parámetros de ruta**:
  - `:instructorId` (`number`): ID entero positivo del instructor.
- **Query params**: Ninguno.
- **Body**: Ninguno.
- **Respuestas**:
  - **`200 OK`**: array JSON de objetos `ClassSession`.
  - **`400 Bad Request`**: `:instructorId` inválido.

---

#### `GET /api/classSessions/schedule/:classScheduleId`

- **Método y ruta**: `GET /api/classSessions/schedule/:classScheduleId`
- **Descripción**: Obtiene todas las sesiones asociadas a un tipo de clase (`ClassSchedule`).
- **Autenticación / roles**: Requiere token. Roles: `ADMIN`, `INSTRUCTOR`, `MEMBER`.
- **Parámetros de ruta**:
  - `:classScheduleId` (`number`): ID entero positivo del tipo de clase.
- **Query params**: Ninguno.
- **Body**: Ninguno.
- **Respuestas**:
  - **`200 OK`**: array JSON de objetos `ClassSession`.
  - **`400 Bad Request`**: `:classScheduleId` inválido.

---

#### `GET /api/classSessions/:id/affected-bookings`

- **Método y ruta**: `GET /api/classSessions/:id/affected-bookings`
- **Descripción**: Previsualiza cuántas sesiones y cuántas reservas confirmadas se verían afectadas al modificar, cancelar o eliminar una sesión con el `scope` indicado.
- **Autenticación / roles**: Requiere token. Rol: `ADMIN`.
- **Parámetros de ruta**:
  - `:id` (`number`): ID entero positivo de la sesión.
- **Query params**:
  - `scope` (`RecurrenceScope`, opcional, default `"this"`): `"this"` \| `"following"` \| `"all"`.
- **Body**: Ninguno.
- **Respuestas**:
  - **`200 OK`**:
    ```json
    {
      "sessionCount": 4,
      "confirmedBookingsCount": 12
    }
    ```
  - **`400 Bad Request`**: `:id` o `scope` inválidos.
  - **`404 Not Found`**: sesión no encontrada.

---

#### `POST /api/classSessions`

- **Método y ruta**: `POST /api/classSessions`
- **Descripción**: Crea una sesión de clase individual o una serie recurrente semanal de forma atómica. Valida que no exista solapamiento horario para el instructor en ninguna de las fechas generadas. En creación recurrente devuelve la primera sesión creada (con `recurrenceId` y `recurrence`).
- **Autenticación / roles**: Requiere token. Rol: `ADMIN`.
- **Parámetros de ruta**: Ninguno.
- **Query params**: Ninguno.
- **Body**:
  | Campo | Tipo | Obligatorio | Restricciones |
  | --- | --- | :---: | --- |
  | `classScheduleId` | `number` | Sí | Entero (ID de un `ClassSchedule` existente). |
  | `instructorId` | `number \| null` | No | Entero (ID de un `Instructor` existente) o `null`. |
  | `date` | `string (ISO 8601)` | Sí | Fecha de la clase (o fecha de inicio si hay `recurrence`). |
  | `startTime` | `string` | Sí | Formato `HH:mm` (24 h, ej. `"09:00"`). |
  | `status` | `ClassStatus` | No | `SCHEDULED` (default) \| `CANCELLED`. |
  | `recurrence` | `object` | No | Configuración opcional de serie semanal. |
  | `recurrence.daysOfWeek` | `number[]` | Sí (si `recurrence`) | Array de enteros del `1` (Lunes) al `7` (Domingo), mínimo 1 elemento. |
  | `recurrence.endDate` | `string (ISO 8601)` | Sí (si `recurrence`) | Debe ser `>= date`, como máximo **1 mes** desde `date` y generar como máximo **35 sesiones** (y al menos 1). |
- **Respuestas**:
  - **`201 Created`**: objeto `ClassSession` creado (o la primera sesión de la serie recurrente).
  - **`400 Bad Request`**: error de validación o reglas de recurrencia (`La recurrencia no puede extenderse más allá de 1 mes`, `La serie supera el límite de 35 clases`, etc.).
  - **`404 Not Found`**: tipo de clase o instructor no encontrados.
  - **`409 Conflict`**:
    ```json
    {
      "statusCode": 409,
      "code": "CONFLICT",
      "message": "El instructor ya tiene una clase asignada que se solapa el 2026-12-10 a las 09:00",
      "details": null
    }
    ```

---

#### `PUT /api/classSessions/:id`

- **Método y ruta**: `PUT /api/classSessions/:id`
- **Descripción**: Actualiza una sesión individual o una serie recurrente según `scope`. No permite modificar `classScheduleId` para proteger cupos y reservas. Si `status` se establece en `"CANCELLED"`, cancela la(s) sesión(es) y sus reservas confirmadas. No permite cambiar `date` en sesiones periódicas ni con `scope` distinto de `"this"`.
- **Autenticación / roles**: Requiere token. Rol: `ADMIN`.
- **Parámetros de ruta**:
  - `:id` (`number`): ID entero positivo de la sesión.
- **Query params**: Ninguno.
- **Body**: todos los campos son opcionales.
  | Campo | Tipo | Obligatorio | Restricciones |
  | --- | --- | :---: | --- |
  | `instructorId` | `number \| null` | No | Entero positivo o `null` (para desasignar instructor). |
  | `date` | `string (ISO 8601)` | No | Solo permitido en sesiones no recurrentes y con `scope: "this"`. |
  | `startTime` | `string` | No | Formato `HH:mm`. |
  | `status` | `ClassStatus` | No | `SCHEDULED` \| `CANCELLED`. |
  | `scope` | `RecurrenceScope` | No | `"this"` (default) \| `"following"` \| `"all"`. |
- **Respuestas**:
  - **`200 OK`**: objeto `ClassSession` actualizado.
  - **`400 Bad Request`**: error de validación o intento de cambiar fecha de sesión periódica / con `scope !== "this"`.
  - **`404 Not Found`**: sesión o instructor no encontrados.
  - **`409 Conflict`**: solapamiento horario de instructor o conflicto interno en la serie.

---

#### `PATCH /api/classSessions/:id/cancel`

- **Método y ruta**: `PATCH /api/classSessions/:id/cancel`
- **Descripción**: Cancela la sesión (o las sesiones alcanzadas por `scope`) y cancela automáticamente sus reservas confirmadas.
- **Autenticación / roles**: Requiere token. Rol: `ADMIN`.
- **Parámetros de ruta**:
  - `:id` (`number`): ID entero positivo de la sesión.
- **Query params**: Ninguno.
- **Body**: opcional.
  | Campo | Tipo | Obligatorio | Restricciones |
  | --- | --- | :---: | --- |
  | `scope` | `RecurrenceScope` | No | `"this"` (default) \| `"following"` \| `"all"`. |
- **Respuestas**:
  - **`200 OK`**:
    ```json
    {
      "message": "Sesión(es) cancelada(s) correctamente"
    }
    ```
  - **`400 Bad Request`**: `:id` o `scope` inválidos.
  - **`404 Not Found`**: sesión no encontrada.

---

#### `DELETE /api/classSessions/:id`

- **Método y ruta**: `DELETE /api/classSessions/:id`
- **Descripción**: Realiza la baja lógica de la sesión (o de las sesiones alcanzadas por `scope`) y cancela sus reservas asociadas.
- **Autenticación / roles**: Requiere token. Rol: `ADMIN`.
- **Parámetros de ruta**:
  - `:id` (`number`): ID entero positivo de la sesión.
- **Query params**:
  - `scope` (`RecurrenceScope`, opcional, default `"this"`): `"this"` \| `"following"` \| `"all"`.
- **Body**: Ninguno.
- **Respuestas**:
  - **`204 No Content`**: sin cuerpo.
  - **`400 Bad Request`**: `:id` o `scope` inválidos.
  - **`404 Not Found`**: sesión no encontrada.

---

### 4.11 Reservas de clase (`/api/classBookings`)

#### `GET /api/classBookings`

- **Método y ruta**: `GET /api/classBookings`
- **Descripción**: Obtiene el listado paginado de reservas de clases.
- **Autenticación / roles**: Requiere token. Roles: `ADMIN`, `INSTRUCTOR`.
- **Parámetros de ruta**: Ninguno.
- **Query params**:
  - `page` (`number`, opcional, default `1`): página (`>= 1`).
  - `limit` (`number`, opcional, default `10`): elementos por página (`1`–`100`).
- **Body**: Ninguno.
- **Respuestas**:
  - **`200 OK`**:
    ```json
    {
      "items": [
        {
          "id": 7,
          "memberId": 3,
          "classSessionId": 10,
          "bookingDate": "2026-12-09T18:00:00.000Z",
          "status": "CONFIRMED",
          "createdAt": "2026-12-09T18:00:00.000Z",
          "updatedAt": "2026-12-09T18:00:00.000Z"
        }
      ],
      "total": 1,
      "page": 1,
      "limit": 10,
      "totalPages": 1
    }
    ```
  - **`400 Bad Request`**: parámetros de paginación inválidos.

---

#### `GET /api/classBookings/me`

- **Método y ruta**: `GET /api/classBookings/me`
- **Descripción**: Obtiene todas las reservas pertenecientes al socio autenticado.
- **Autenticación / roles**: Requiere token. Rol: `MEMBER`.
- **Parámetros de ruta**: Ninguno.
- **Query params**: Ninguno.
- **Body**: Ninguno.
- **Respuestas**:
  - **`200 OK`**: array JSON de objetos `ClassBooking`.

---

#### `GET /api/classBookings/:id`

- **Método y ruta**: `GET /api/classBookings/:id`
- **Descripción**: Obtiene el detalle de una reserva por su ID. Si el rol es `MEMBER`, solo puede consultar reservas propias.
- **Autenticación / roles**: Requiere token. Roles: `ADMIN`, `INSTRUCTOR`, `MEMBER` *(solo reservas propias)*.
- **Parámetros de ruta**:
  - `:id` (`number`): ID entero positivo de la reserva.
- **Query params**: Ninguno.
- **Body**: Ninguno.
- **Respuestas**:
  - **`200 OK`**: objeto `ClassBooking`.
  - **`400 Bad Request`**: `:id` inválido.
  - **`403 Forbidden`**: un `MEMBER` intenta ver la reserva de otro socio (`No tienes permiso para ver esta reserva`).
  - **`404 Not Found`**: `Asistencia a clase con ID X no encontrada`.

---

#### `POST /api/classBookings`

- **Método y ruta**: `POST /api/classBookings`
- **Descripción**: Crea una reserva confirmada para un socio en una sesión de clase programada (`SCHEDULED`) y descuenta 1 cupo en `remainingCapacity` de forma atómica. Si existía una reserva previa cancelada o eliminada para el mismo socio y sesión, la reactiva. Valida que el socio esté `ACTIVE`, tenga membresía `ACTIVE` no vencida y que la fecha de la clase esté cubierta por la vigencia de la membresía.
- **Autenticación / roles**: Requiere token. Roles: `ADMIN`, `MEMBER` *(un `MEMBER` solo puede reservar usando su propio `memberId`)*.
- **Parámetros de ruta**: Ninguno.
- **Query params**: Ninguno.
- **Body**:
  | Campo | Tipo | Obligatorio | Restricciones |
  | --- | --- | :---: | --- |
  | `memberId` | `number` | Sí | Entero `>= 1`. |
  | `classSessionId` | `number` | Sí | Entero `>= 1`. |
- **Respuestas**:
  - **`201 Created`**: objeto `ClassBooking` creado o reactivado.
  - **`400 Bad Request`**: error de validación Zod.
  - **`403 Forbidden`**: un `MEMBER` intenta reservar para otro socio (`No tienes permiso para reservar clases para otro socio`).
  - **`404 Not Found`**: sesión no encontrada/cancelada o socio no encontrado.
  - **`409 Conflict`**: reserva duplicada, sin cupos disponibles, socio inactivo, sin membresía activa, membresía vencida o fecha de clase fuera de vigencia:
    ```json
    {
      "statusCode": 409,
      "code": "CONFLICT",
      "message": "No hay cupos disponibles",
      "details": null
    }
    ```

---

#### `PATCH /api/classBookings/:id` *(alias legacy: `PUT /api/classBookings/:id`)*

- **Método y ruta**: `PATCH /api/classBookings/:id` (también disponible como `PUT /api/classBookings/:id`).
- **Descripción**: Actualiza el estado de una reserva (`CONFIRMED` ↔ `CANCELLED`) ajustando atómicamente `remainingCapacity` de la sesión (+1 al cancelar, -1 al reconfirmar, validando nuevamente cupo y elegibilidad del socio al reconfirmar).
- **Autenticación / roles**: Requiere token. Roles: `ADMIN`, `MEMBER` *(solo reservas propias)*.
- **Parámetros de ruta**:
  - `:id` (`number`): ID entero positivo de la reserva.
- **Query params**: Ninguno.
- **Body**:
  | Campo | Tipo | Obligatorio | Restricciones |
  | --- | --- | :---: | --- |
  | `status` | `ClassBookingStatus` | No *(default `"CONFIRMED"`)* | `CONFIRMED` \| `CANCELLED`. |
- **Respuestas**:
  - **`200 OK`**: objeto `ClassBooking` actualizado.
  - **`400 Bad Request`**: error de validación.
  - **`403 Forbidden`**: un `MEMBER` intenta modificar una reserva ajena.
  - **`404 Not Found`**: reserva o sesión no disponibles.
  - **`409 Conflict`**: al reconfirmar, falta de cupo o socio/membresía no elegible.

---

#### `DELETE /api/classBookings/:id`

- **Método y ruta**: `DELETE /api/classBookings/:id`
- **Descripción**: Cancela y da de baja lógica una reserva confirmada, liberando 1 cupo en la sesión de clase asociada.
- **Autenticación / roles**: Requiere token. Roles: `ADMIN`, `MEMBER` *(solo reservas propias)*.
- **Parámetros de ruta**:
  - `:id` (`number`): ID entero positivo de la reserva.
- **Query params**: Ninguno.
- **Body**: Ninguno.
- **Respuestas**:
  - **`204 No Content`**: sin cuerpo.
  - **`400 Bad Request`**: `:id` inválido.
  - **`403 Forbidden`**: un `MEMBER` intenta cancelar una reserva ajena.
  - **`404 Not Found`**: reserva no encontrada.
  - **`409 Conflict`**: `La reserva ya está cancelada`.

---

### 4.12 Ejercicios (`/api/exercises`)

#### `GET /api/exercises`

- **Método y ruta**: `GET /api/exercises`
- **Descripción**: Obtiene el listado paginado de ejercicios del catálogo, con filtros opcionales por grupo muscular, dificultad y nombre.
- **Autenticación / roles**: Requiere token. Roles: `ADMIN`, `INSTRUCTOR`, `MEMBER`.
- **Parámetros de ruta**: Ninguno.
- **Query params**:
  - `page` (`number`, opcional, default `1`): página.
  - `limit` (`number`, opcional, default `10`): elementos por página.
  - `muscleGroup` (`string`, opcional): filtra por grupo muscular.
  - `difficulty` (`DifficultyLevelExercise`, opcional): `BEGINNER` \| `INTERMEDIATE` \| `ADVANCED`.
  - `name` (`string`, opcional): búsqueda por nombre.
- **Body**: Ninguno.
- **Respuestas**:
  - **`200 OK`**:
    ```json
    {
      "items": [
        {
          "id": 1,
          "name": "Press de banca",
          "description": "Empuje horizontal con barra sobre banco plano",
          "muscleGroup": "Pecho",
          "difficultyLevel": "INTERMEDIATE",
          "createdAt": "2026-07-18T03:30:00.000Z",
          "updatedAt": "2026-09-06T20:10:00.000Z"
        }
      ],
      "total": 1,
      "page": 1,
      "limit": 10,
      "totalPages": 1
    }
    ```

---

#### `GET /api/exercises/:id`

- **Método y ruta**: `GET /api/exercises/:id`
- **Descripción**: Obtiene un ejercicio por su ID.
- **Autenticación / roles**: Requiere token. Roles: `ADMIN`, `INSTRUCTOR`, `MEMBER`.
- **Parámetros de ruta**:
  - `:id` (`number`): ID entero positivo del ejercicio.
- **Query params**: Ninguno.
- **Body**: Ninguno.
- **Respuestas**:
  - **`200 OK`**: objeto `Exercise`.
  - **`400 Bad Request`**: `:id` inválido.
  - **`404 Not Found`**: `Ejercicio con ID X no encontrado`.

---

#### `POST /api/exercises`

- **Método y ruta**: `POST /api/exercises`
- **Descripción**: Crea un nuevo ejercicio en el catálogo. La combinación `(name, muscleGroup)` debe ser única.
- **Autenticación / roles**: Requiere token. Roles: `ADMIN`, `INSTRUCTOR`.
- **Parámetros de ruta**: Ninguno.
- **Query params**: Ninguno.
- **Body**:
  | Campo | Tipo | Obligatorio | Restricciones |
  | --- | --- | :---: | --- |
  | `name` | `string` | Sí | 1 a 200 caracteres. |
  | `description` | `string \| null` | No | Máximo 1000 caracteres. |
  | `muscleGroup` | `string` | Sí | 1 a 100 caracteres. |
  | `difficultyLevel` | `DifficultyLevelExercise` | Sí | `BEGINNER` \| `INTERMEDIATE` \| `ADVANCED`. |
- **Respuestas**:
  - **`201 Created`**: objeto `Exercise` creado.
  - **`400 Bad Request`**: error de validación Zod.
  - **`409 Conflict`**: ya existe un ejercicio con el mismo `name` y `muscleGroup` (`P2002`).

---

#### `PATCH /api/exercises/:id`

- **Método y ruta**: `PATCH /api/exercises/:id`
- **Descripción**: Actualiza parcialmente un ejercicio existente.
- **Autenticación / roles**: Requiere token. Roles: `ADMIN`, `INSTRUCTOR`.
- **Parámetros de ruta**:
  - `:id` (`number`): ID entero positivo del ejercicio.
- **Query params**: Ninguno.
- **Body**: todos los campos son opcionales (`name`, `description`, `muscleGroup`, `difficultyLevel`).
- **Respuestas**:
  - **`200 OK`**: objeto `Exercise` actualizado.
  - **`400 Bad Request`**: error de validación.
  - **`404 Not Found`**: ejercicio no encontrado.
  - **`409 Conflict`**: violación de unicidad `(name, muscleGroup)`.

---

#### `DELETE /api/exercises/:id`

- **Método y ruta**: `DELETE /api/exercises/:id`
- **Descripción**: Realiza la baja lógica de un ejercicio.
- **Autenticación / roles**: Requiere token. Rol: `ADMIN`.
- **Parámetros de ruta**:
  - `:id` (`number`): ID entero positivo del ejercicio.
- **Query params**: Ninguno.
- **Body**: Ninguno.
- **Respuestas**:
  - **`204 No Content`**: sin cuerpo.
  - **`400 Bad Request`**: `:id` inválido.
  - **`404 Not Found`**: ejercicio no encontrado.

---

### 4.13 Rutinas (`/api/routines`)

#### `GET /api/routines`

- **Método y ruta**: `GET /api/routines`
- **Descripción**: Obtiene el listado paginado de rutinas de entrenamiento incluyendo sus ejercicios asociados (`routineExercises`).
- **Autenticación / roles**: Requiere token. Roles: `ADMIN`, `INSTRUCTOR`, `MEMBER`.
- **Parámetros de ruta**: Ninguno.
- **Query params**:
  - `page` (`number`, opcional, default `1`): página (`>= 1`).
  - `limit` (`number`, opcional, default `10`): elementos por página (`1`–`100`).
- **Body**: Ninguno.
- **Respuestas**:
  - **`200 OK`**:
    ```json
    {
      "items": [
        {
          "id": 1,
          "name": "Full Body Inicial",
          "description": "Rutina de adaptación de 3 días",
          "difficulty": "BEGINNER",
          "instructorId": 1,
          "createdAt": "2026-09-01T12:00:00.000Z",
          "updatedAt": "2026-09-12T10:00:00.000Z",
          "routineExercises": [
            {
              "id": 1,
              "routineId": 1,
              "exerciseId": 1,
              "order": 1,
              "reps": 12,
              "sets": 3,
              "weight": 40,
              "notes": "Descanso de 60 segundos",
              "createdAt": "2026-09-01T12:00:00.000Z",
              "updatedAt": "2026-09-12T10:00:00.000Z",
              "exercise": {
                "id": 1,
                "name": "Press de banca",
                "description": "Empuje horizontal con barra sobre banco plano",
                "muscleGroup": "Pecho",
                "difficultyLevel": "INTERMEDIATE",
                "createdAt": "2026-07-18T03:30:00.000Z",
                "updatedAt": "2026-09-06T20:10:00.000Z"
              }
            }
          ]
        }
      ],
      "total": 1,
      "page": 1,
      "limit": 10,
      "totalPages": 1
    }
    ```
  - **`400 Bad Request`**: parámetros de paginación inválidos.

---

#### `GET /api/routines/:id`

- **Método y ruta**: `GET /api/routines/:id`
- **Descripción**: Obtiene una rutina por su ID con el detalle de sus `routineExercises`.
- **Autenticación / roles**: Requiere token. Roles: `ADMIN`, `INSTRUCTOR`, `MEMBER`.
- **Parámetros de ruta**:
  - `:id` (`number`): ID entero positivo de la rutina.
- **Query params**: Ninguno.
- **Body**: Ninguno.
- **Respuestas**:
  - **`200 OK`**: objeto `RoutineDetail` (misma estructura que los ítems de `GET /api/routines`).
  - **`400 Bad Request`**: `:id` inválido.
  - **`404 Not Found`**: `Routine con ID X no encontrada`.

---

#### `POST /api/routines`

- **Método y ruta**: `POST /api/routines`
- **Descripción**: Crea una nueva rutina asociada automáticamente al instructor autenticado (`instructorId` se obtiene del token JWT) y, opcionalmente, registra su lista inicial de ejercicios.
- **Autenticación / roles**: Requiere token. Rol: `INSTRUCTOR`.
- **Parámetros de ruta**: Ninguno.
- **Query params**: Ninguno.
- **Body**:
  | Campo | Tipo | Obligatorio | Restricciones |
  | --- | --- | :---: | --- |
  | `name` | `string` | Sí | 1 a 200 caracteres. |
  | `description` | `string` | No | Máximo 1000 caracteres. |
  | `difficulty` | `DifficultyLevelExercise` | Sí | `BEGINNER` \| `INTERMEDIATE` \| `ADVANCED`. |
  | `exercises` | `object[]` | No | Lista de ejercicios a incluir en la rutina. |
  | `exercises[].exerciseId` | `number` | Sí (si `exercises`) | Entero positivo existente en `exercises`. |
  | `exercises[].order` | `number \| null` | No | Entero `>= 0`. |
  | `exercises[].reps` | `number \| null` | No | Entero `>= 0`. |
  | `exercises[].sets` | `number \| null` | No | Entero `>= 0`. |
  | `exercises[].weight` | `number \| null` | No | Número `>= 0`. |
  | `exercises[].notes` | `string \| null` | No | Máximo 500 caracteres. |
- **Respuestas**:
  - **`201 Created`**: objeto `RoutineDetail` creado.
  - **`400 Bad Request`**: error de validación Zod.
  - **`404 Not Found`**: perfil de instructor no encontrado o alguno de los `exerciseId` no existe (`Ejercicios no encontrados: 99`).

---

#### `PATCH /api/routines/:id`

- **Método y ruta**: `PATCH /api/routines/:id`
- **Descripción**: Actualiza una rutina existente. Si se envía el array `exercises`, reemplaza por completo los ejercicios de la rutina. Solo puede ejecutarlo el instructor propietario de la rutina.
- **Autenticación / roles**: Requiere token. Rol: `INSTRUCTOR` *(solo propietario de la rutina)*.
- **Parámetros de ruta**:
  - `:id` (`number`): ID entero positivo de la rutina.
- **Query params**: Ninguno.
- **Body**: todos los campos son opcionales (`name`, `description`, `difficulty`, `exercises`), con las mismas restricciones de `POST /api/routines`.
- **Respuestas**:
  - **`200 OK`**: objeto `RoutineDetail` actualizado.
  - **`400 Bad Request`**: error de validación Zod.
  - **`403 Forbidden`**: el instructor autenticado no es propietario de la rutina (`No tienes permiso para modificar esta rutina`).
  - **`404 Not Found`**: rutina, instructor o ejercicios referenciados no encontrados.

---

#### `DELETE /api/routines/:id`

- **Método y ruta**: `DELETE /api/routines/:id`
- **Descripción**: Realiza la baja lógica de una rutina. Solo puede ejecutarlo el instructor propietario.
- **Autenticación / roles**: Requiere token. Rol: `INSTRUCTOR` *(solo propietario de la rutina)*.
- **Parámetros de ruta**:
  - `:id` (`number`): ID entero positivo de la rutina.
- **Query params**: Ninguno.
- **Body**: Ninguno.
- **Respuestas**:
  - **`204 No Content`**: sin cuerpo.
  - **`400 Bad Request`**: `:id` inválido.
  - **`403 Forbidden`**: `No tienes permiso para eliminar esta rutina`.
  - **`404 Not Found`**: rutina o instructor no encontrados.

---

### 4.14 Ejercicios de rutina (`/api/routineExercise`)

> **Nota de implementación en endpoints de escritura (`POST`, `PATCH`, `DELETE`)**: a nivel de middleware de rutas se autoriza a `ADMIN` e `INSTRUCTOR`; sin embargo, internamente el controlador actual (`routineExercise.controller.ts`) busca `req.user.id` (legacy) o `req.body.instructorId` y el servicio verifica que el propietario de la rutina coincida con ese `instructorId` y que el rol resuelto sea `'instructor'`. Para administrar ejercicios de una rutina de forma integrada con JWT se recomienda preferir `POST /api/routines` y `PATCH /api/routines/:id`.

#### `GET /api/routineExercise`

- **Método y ruta**: `GET /api/routineExercise`
- **Descripción**: Obtiene la lista de ejercicios asignados a rutinas, con filtro opcional por `routineId` y soporte opcional de `page` y `limit`. Devuelve un array directo.
- **Autenticación / roles**: Requiere token. Roles: `ADMIN`, `INSTRUCTOR`, `MEMBER`.
- **Parámetros de ruta**: Ninguno.
- **Query params**:
  - `routineId` (`number`, opcional): filtra los ejercicios pertenecientes a una rutina específica.
  - `page` (`number`, opcional): página.
  - `limit` (`number`, opcional): cantidad de registros por página.
- **Body**: Ninguno.
- **Respuestas**:
  - **`200 OK`**:
    ```json
    [
      {
        "id": 1,
        "routineId": 1,
        "exerciseId": 1,
        "order": 1,
        "reps": 12,
        "sets": 3,
        "weight": 40,
        "notes": "Descanso de 60 segundos",
        "createdAt": "2026-09-01T12:00:00.000Z",
        "updatedAt": "2026-09-12T10:00:00.000Z",
        "exercise": {
          "id": 1,
          "name": "Press de banca",
          "description": "Empuje horizontal con barra sobre banco plano",
          "muscleGroup": "Pecho",
          "difficultyLevel": "INTERMEDIATE",
          "createdAt": "2026-07-18T03:30:00.000Z",
          "updatedAt": "2026-09-06T20:10:00.000Z"
        }
      }
    ]
    ```

---

#### `GET /api/routineExercise/:id`

- **Método y ruta**: `GET /api/routineExercise/:id`
- **Descripción**: Obtiene un registro `RoutineExercise` por su ID.
- **Autenticación / roles**: Requiere token. Roles: `ADMIN`, `INSTRUCTOR`, `MEMBER`.
- **Parámetros de ruta**:
  - `:id` (`number`): ID entero positivo del registro.
- **Query params**: Ninguno.
- **Body**: Ninguno.
- **Respuestas**:
  - **`200 OK`**: objeto `RoutineExercise`.
  - **`400 Bad Request`**: `:id` inválido.
  - **`404 Not Found`**: `RoutineExercise con ID X no encontrado`.

---

#### `GET /api/routineExercise/routine/:routineId`

- **Método y ruta**: `GET /api/routineExercise/routine/:routineId`
- **Descripción**: Obtiene todos los ejercicios configurados para una rutina específica.
- **Autenticación / roles**: Requiere token. Roles: `ADMIN`, `INSTRUCTOR`, `MEMBER`.
- **Parámetros de ruta**:
  - `:routineId` (`number`): ID entero positivo de la rutina.
- **Query params**: Ninguno.
- **Body**: Ninguno.
- **Respuestas**:
  - **`200 OK`**: array JSON de objetos `RoutineExercise`.
  - **`400 Bad Request`**: `:routineId` inválido.

---

#### `POST /api/routineExercise`

- **Método y ruta**: `POST /api/routineExercise`
- **Descripción**: Agrega un ejercicio a una rutina existente verificando propiedad de la rutina.
- **Autenticación / roles**: Requiere token. Roles en ruta: `ADMIN`, `INSTRUCTOR` *(ver nota de implementación al inicio de la sección 4.14)*.
- **Parámetros de ruta**: Ninguno.
- **Query params**: Ninguno.
- **Body**:
  | Campo | Tipo | Obligatorio | Restricciones |
  | --- | --- | :---: | --- |
  | `routineId` | `number` | Sí | Entero positivo (rutina existente). |
  | `exerciseId` | `number` | Sí | Entero positivo (ejercicio existente). |
  | `order` | `number \| null` | No | Entero `>= 0`. |
  | `reps` | `number \| null` | No | Entero `>= 0`. |
  | `sets` | `number \| null` | No | Entero `>= 0`. |
  | `weight` | `number \| null` | No | Número `>= 0`. |
  | `notes` | `string \| null` | No | Máximo 500 caracteres. |
  | `instructorId` | `number` | Ver nota 4.14 | Requerido por el controlador actual para verificar autoría de la rutina. |
- **Respuestas**:
  - **`201 Created`**: objeto `RoutineExercise` creado.
  - **`400 Bad Request`**: error de validación Zod o `instructorId` faltante.
  - **`401 Unauthorized`**: el instructor indicado no es propietario de la rutina (`No sos propietario de la rutina`).
  - **`404 Not Found`**: rutina o ejercicio no encontrados.

---

#### `PATCH /api/routineExercise/:id`

- **Método y ruta**: `PATCH /api/routineExercise/:id`
- **Descripción**: Actualiza parcialmente un ejercicio dentro de una rutina (series, repeticiones, peso, orden, notas, etc.).
- **Autenticación / roles**: Requiere token. Roles en ruta: `ADMIN`, `INSTRUCTOR` *(ver nota de implementación al inicio de la sección 4.14)*.
- **Parámetros de ruta**:
  - `:id` (`number`): ID entero positivo del registro `RoutineExercise`.
- **Query params**: Ninguno.
- **Body**: campos opcionales (`routineId`, `exerciseId`, `order`, `reps`, `sets`, `weight`, `notes`) + `instructorId` según nota de la sección 4.14.
- **Respuestas**:
  - **`200 OK`**: objeto `RoutineExercise` actualizado.
  - **`400 Bad Request`**: error de validación Zod o `instructorId` faltante.
  - **`401 Unauthorized`**: el instructor no es propietario de la rutina.
  - **`404 Not Found`**: `RoutineExercise con ID X no encontrado`.

---

#### `DELETE /api/routineExercise/:id`

- **Método y ruta**: `DELETE /api/routineExercise/:id`
- **Descripción**: Elimina lógicamente un ejercicio de una rutina.
- **Autenticación / roles**: Requiere token. Roles en ruta: `ADMIN`, `INSTRUCTOR` *(ver nota de implementación al inicio de la sección 4.14)*.
- **Parámetros de ruta**:
  - `:id` (`number`): ID entero positivo del registro `RoutineExercise`.
- **Query params**: Ninguno.
- **Body**: requiere `instructorId` en el body según la nota de la sección 4.14.
- **Respuestas**:
  - **`204 No Content`**: sin cuerpo.
  - **`400 Bad Request`**: `:id` inválido o `instructorId` faltante.
  - **`401 Unauthorized`**: el instructor no es propietario de la rutina.
  - **`404 Not Found`**: `RoutineExercise con ID X no encontrado`.
