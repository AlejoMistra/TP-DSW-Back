# Backend — Sistema de Gestión de Gimnasio

API REST para la administración integral de un gimnasio: gestión de usuarios, socios, instructores, planes de membresía, membresías, pagos (presenciales y online con Mercado Pago), recordatorios de vencimiento por email, tipos de clase, sesiones individuales y recurrentes, reservas, ejercicios y rutinas de entrenamiento.

> **Documentación del proyecto**: consultar [**`docs/README.md`**](./docs/README.md) para acceder al índice general de documentación, incluyendo la referencia completa de endpoints ([`docs/API.md`](./docs/API.md)), la propuesta y modelo de datos ([`docs/proposal.md`](./docs/proposal.md)), la guía y evidencia de testing ([`docs/TESTING.md`](./docs/TESTING.md)), el seguimiento de metodología ágil y las minutas de reunión.

---

## Stack tecnológico

- **Runtime y lenguaje**: Node.js (`>= 20.0.0`), TypeScript
- **Framework HTTP**: Express 5
- **Base de datos y ORM**: MySQL / MariaDB, Prisma ORM 7 (`@prisma/adapter-mariadb`)
- **Validación**: Zod + `prisma-zod-generator`
- **Autenticación y seguridad**: JWT (`jsonwebtoken`), `bcrypt`, CORS, `express-rate-limit`
- **Integraciones**: Mercado Pago SDK (Checkout Pro + Webhooks), Nodemailer (SMTP con simulación en consola)
- **Testing**: Vitest + Supertest

---

## Instalación y ejecución local

Instrucciones para instalar y correr el proyecto desde cero.

### 1. Requisitos previos

- **Node.js `>= 20.0.0`** ([descargar Node.js](https://nodejs.org/))
- **pnpm** (gestor de paquetes del proyecto). Si no está instalado, puede habilitarse con:
  ```bash
  corepack enable
  # o alternativamente:
  npm install -g pnpm
  ```
- **MySQL o MariaDB** en ejecución de forma local (o una instancia remota como TiDB Cloud).

### 2. Clonar el repositorio e instalar dependencias

```bash
git clone https://github.com/AlejoMistra/Back-TP-DSW.git
cd Back-TP-DSW
pnpm install
```

> `pnpm install` ejecuta automáticamente `prisma generate` al finalizar (`postinstall`).

### 3. Crear la base de datos

Asegurarse de que la base de datos exista en el servidor MySQL/MariaDB local (por defecto `tp_dsw`):

```sql
CREATE DATABASE tp_dsw;
```

### 4. Configurar variables de entorno

Copiar el archivo de plantilla en la raíz del proyecto:

```bash
cp .env.example .env
```

Editar `.env` con la configuración local. Para ejecutar en desarrollo, lo mínimo necesario es configurar la conexión a la base de datos y `JWT_SECRET`:

```env
PORT=3000
NODE_ENV=development

# Opción A: URL completa (recomendado)
DATABASE_URL="mysql://root:tu_password@localhost:3306/tp_dsw"

# Opción B: Variables individuales (si se usa esta opción, comentar DATABASE_URL)
# DATABASE_HOST=localhost
# DATABASE_PORT=3306
# DATABASE_USER=root
# DATABASE_PASSWORD=tu_password
# DATABASE_NAME=tp_dsw

JWT_SECRET="una_clave_secreta_para_desarrollo"
FRONTEND_URL="http://localhost:5173"
```

> **Integraciones opcionales**:
> - **Email (SMTP)**: si no se configuran `SMTP_HOST`, `SMTP_USER` y `SMTP_PASS`, los correos de recordatorio se simulan automáticamente en la consola sin fallar.
> - **Mercado Pago**: las variables `MERCADO_PAGO_*` solo son necesarias si se desea probar el flujo de Checkout Pro y webhooks. Ver la tabla completa de variables en [`docs/API.md`](./docs/API.md#variables-de-entorno-env).

### 5. Aplicar migraciones y poblar datos iniciales

```bash
# Generar cliente Prisma y esquemas Zod
pnpm db:generate

# Crear las tablas aplicando las migraciones
pnpm db:migrate

# (Opcional, recomendado) Cargar datos de prueba (usuarios, planes, clases y ejercicios)
pnpm db:seed
```

### 6. Ejecutar el servidor

**Modo desarrollo** (recompila y reinicia automáticamente ante cambios):

```bash
pnpm dev
```

**Modo producción** (compilación previa + ejecución de `dist/server.js`):

```bash
pnpm build
pnpm start
```

El servidor quedará disponible en **`http://localhost:3000`** (prefijo de la API: **`http://localhost:3000/api`**).

### 7. Verificar la instalación

Comprobar que el servidor responde correctamente abriendo `http://localhost:3000/health` en el navegador o ejecutando:

```bash
curl http://localhost:3000/health
```

Respuesta esperada:

```json
{ "status": "ok", "uptime": 12.34 }
```

Si se ejecutó `pnpm db:seed`, se crean usuarios listos para iniciar sesión en `POST /api/auth/login`:

| Rol | Email | Contraseña |
| --- | --- | --- |
| `ADMIN` | `admin@gym.com` | `admin1234` |
| `INSTRUCTOR` | `gabrielmartinez@gmail.com` | `instructor1234` |
| `MEMBER` | `juan.perez@example.com` | `member1234` |

*(Volver a ejecutar `pnpm db:seed` restablece estas credenciales.)*

---

## Scripts disponibles (`package.json`)

| Script | Descripción |
| --- | --- |
| `pnpm dev` | Compila TypeScript en modo watch y reinicia el servidor automáticamente. |
| `pnpm build` | Ejecuta `prisma generate` y compila TypeScript en `dist/`. |
| `pnpm start` | Inicia el servidor compilado (`node ./dist/server.js`). |
| `pnpm start:migrate` | Aplica migraciones pendientes (`prisma migrate deploy`) e inicia el servidor. |
| `pnpm db:generate` | Genera el cliente Prisma (`src/generated/prisma`) y los esquemas Zod (`src/generated/zod`). |
| `pnpm db:migrate` | Aplica o crea migraciones de base de datos en desarrollo (`prisma migrate dev`). |
| `pnpm db:deploy` | Aplica migraciones en entornos productivos (`prisma migrate deploy`). |
| `pnpm db:seed` | Ejecuta `prisma/seed.ts` para poblar datos iniciales de prueba. |
| `pnpm test` | Ejecuta toda la suite de pruebas (unitarias e integración) con Vitest. |
| `pnpm test:watch` | Ejecuta Vitest en modo interactivo/watch. |
| `pnpm test:unit` | Ejecuta solo los tests unitarios ubicados en `src/`. |
| `pnpm test:integration` | Ejecuta solo los tests de integración ubicados en `test/integration/`. |
| `pnpm test:coverage` | Ejecuta todos los tests y genera el reporte de cobertura. |

---

## Documentación del proyecto

Toda la documentación técnica, funcional y de seguimiento se encuentra centralizada en [**`docs/README.md`**](./docs/README.md):

- [**`docs/README.md`**](./docs/README.md): índice general, despliegue en producción, metodología ágil (GitHub Projects + Issues + PRs) y enlace a las [minutas de reunión en `TP-DSW`](https://github.com/AlejoMistra/TP-DSW/blob/master/minutas_reunion.md).
- [**`docs/API.md`**](./docs/API.md): introducción, stack, variables de entorno, convenciones, autenticación JWT (`PRE_AUTH`), **matriz de permisos por rol** (`ADMIN`, `INSTRUCTOR`, `MEMBER`) y referencia detallada de todos los endpoints (`auth`, `users`, `members`, `instructors`, `membership-plans`, `memberships`, `payments`, `classSchedules`, `classSessions`, `classBookings`, `exercises`, `routines` y `routineExercise`).
- [**`docs/proposal.md`**](./docs/proposal.md): referencia a la propuesta oficial de `TP-DSW`, alcance funcional y diagrama de clases actualizado con `prisma/schema.prisma`.
- [**`docs/TESTING.md`**](./docs/TESTING.md): estrategia de pruebas (unitarias, integración y `.http`), comandos de ejecución y evidencia de los 207 tests automatizados.

---

## Arquitectura y estructura del proyecto

El backend sigue una organización modular por dominio dentro de `src/modules/` y una arquitectura en capas:

- **`routes`**: define los endpoints HTTP y encadena los middlewares de autenticación, autorización (`authorize`), rate limiting y validación (`validate`).
- **`controller`**: recibe los datos validados (`req.validated`), invoca al servicio y devuelve la respuesta HTTP.
- **`service`**: encapsula la lógica de negocio, transacciones y coordinación entre repositorios.
- **`repository`**: implementa el acceso a datos con Prisma Client.
- **`schemas`**: define los esquemas Zod de entrada/salida (apoyándose en los esquemas generados por `prisma-zod-generator`).

```text
.
├── docs/
│   ├── README.md               # Índice de documentación, metodología y deploy
│   ├── API.md                  # Documentación completa de la API REST
│   ├── proposal.md             # Propuesta referenciada a TP-DSW y modelo de datos
│   └── TESTING.md              # Estrategia, comandos y evidencia de testing
├── prisma/
│   ├── migrations/             # Migraciones SQL versionadas
│   ├── schema.prisma           # Modelo de datos y anotaciones @zod
│   ├── seed.ts                 # Seeder de datos iniciales
│   └── zod-generator.config.json
├── src/
│   ├── app.ts                  # Configuración de Express, CORS, rutas y errorHandler
│   ├── server.ts               # Arranque HTTP y graceful shutdown
│   ├── config/                 # Configuración de CORS, Email (SMTP) y Mercado Pago
│   ├── generated/              # Artefactos generados por Prisma y Zod (pnpm db:generate)
│   ├── lib/prisma.ts           # Instancia compartida de Prisma Client
│   ├── middlewares/            # auth, authorization, validate, rateLimit, errorHandler
│   ├── modules/                # Módulos de dominio (auth, user, member, instructor, etc.)
│   ├── services/email/         # Servicio y plantillas de correo electrónico
│   ├── shared/                 # Constantes, paginación, esquemas comunes e instancias
│   └── utils/                  # Errores personalizados y utilidades
├── test/
│   ├── *.http                  # Colecciones de requests HTTP para pruebas manuales
│   └── integration/            # Tests de integración con Supertest
├── .env.example
├── package.json
├── prisma.config.ts
├── render.yaml                 # Blueprint de despliegue para Render
└── vitest.config.ts
```

---

## Despliegue en producción (Render + TiDB Cloud)

- **URL de producción (API)**: [https://back-tp-dsw-whzb.onrender.com](https://back-tp-dsw-whzb.onrender.com) (`GET /health`)

La arquitectura de producción utiliza **TiDB Cloud** (MySQL Serverless con TLS/SSL) y **Render** (Web Service gestionado mediante `render.yaml`):

1. **TiDB Cloud**: crear un clúster Serverless gratuito y copiar la cadena de conexión `DATABASE_URL` con TLS (`?sslaccept=strict`).
2. **Render**: crear un nuevo **Blueprint** apuntando al repositorio; `render.yaml` configura automáticamente:
   - **Build Command**: `pnpm run db:deploy && pnpm run build`
   - **Start Command**: `pnpm run start`
   - **Health Check Path**: `/health`
3. **Variables de entorno requeridas en Render**: `DATABASE_URL`, `JWT_SECRET`, `NODE_ENV=production` y `FRONTEND_URL` (URL pública del frontend para CORS; opcionalmente `SMTP_*` y `MERCADO_PAGO_*`).
4. **Seed inicial (opcional)**: ejecutar `pnpm db:seed` desde la Shell de Render o localmente pasando la `DATABASE_URL` remota.
