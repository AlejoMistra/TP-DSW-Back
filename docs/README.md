# Documentación — Backend (`Back-TP-DSW`)

Documentación técnica y de seguimiento del backend del **Sistema de Gestión de Gimnasio (MyGymManager)** desarrollado para la materia **Desarrollo de Software (DSW)**.

---

## Índice de documentación

| Documento | Descripción |
| --- | --- |
| [**`API.md`**](./API.md) | Especificación completa de la API REST: autenticación JWT, flujo `PRE_AUTH`, matriz de permisos por rol (`ADMIN`, `INSTRUCTOR`, `MEMBER`), variables de entorno y referencia de todos los endpoints. |
| [**`proposal.md`**](./proposal.md) | Referencia a la propuesta oficial en `TP-DSW`, integrantes, enlaces a repositorios/PRs, modelo de datos actualizado (diagrama Mermaid sincronizado con Prisma) y alcance funcional. |
| [**`TESTING.md`**](./TESTING.md) | Estrategia de testing (unitarios con Vitest, integración con Supertest, colecciones `.http`), comandos de ejecución y evidencia real de los 207 tests del backend. |

### Documentación en repositorios hermanos

- **Propuesta central (`TP-DSW`)**: [`AlejoMistra/TP-DSW/proposal.md`](https://github.com/AlejoMistra/TP-DSW/blob/master/proposal.md)
- **Minutas de reunión (`TP-DSW`)**: [`AlejoMistra/TP-DSW/minutas_reunion.md`](https://github.com/AlejoMistra/TP-DSW/blob/master/minutas_reunion.md)
- **Documentación Frontend (`Front-TP-DSW`)**: [`AlejoMistra/Front-TP-DSW/docs/README.md`](https://github.com/AlejoMistra/Front-TP-DSW/blob/main/docs/README.md)

---

## Despliegue en producción

| Servicio | Plataforma | Enlace / Detalle |
| --- | --- | --- |
| **API Backend** | Render (Blueprint `render.yaml`) | [https://back-tp-dsw-whzb.onrender.com](https://back-tp-dsw-whzb.onrender.com) · Healthcheck: [`/health`](https://back-tp-dsw-whzb.onrender.com/health) |
| **Base de datos** | TiDB Cloud (MySQL Serverless con TLS) | Conectada mediante `DATABASE_URL` con `@prisma/adapter-mariadb` |
| **Aplicación Frontend** | Vercel (`Front-TP-DSW/gym-frontend`) | [https://tp-dsw-front.vercel.app](https://tp-dsw-front.vercel.app) |

---

## Metodología ágil, seguimiento y minutas

El desarrollo del proyecto se organizó de manera iterativa e incremental utilizando herramientas nativas de GitHub y reuniones semanales del equipo:

- **Seguimiento de tareas**: gestionado mediante **GitHub Projects** y los **GitHub Issues** de cada repositorio:
  - Issues Backend: [`AlejoMistra/Back-TP-DSW/issues`](https://github.com/AlejoMistra/Back-TP-DSW/issues)
  - Issues Frontend: [`AlejoMistra/Front-TP-DSW/issues`](https://github.com/AlejoMistra/Front-TP-DSW/issues)
- **Integración mediante Pull Requests**: cada funcionalidad o corrección se desarrolló en una rama vinculada a su issue (`feature/<issue>`, `fix/<issue>`) y se integró mediante revisión de PR:
  - Pull Requests Backend: [`AlejoMistra/Back-TP-DSW/pulls`](https://github.com/AlejoMistra/Back-TP-DSW/pulls)
  - Pull Requests Frontend: [`AlejoMistra/Front-TP-DSW/pulls`](https://github.com/AlejoMistra/Front-TP-DSW/pulls)
- **Minutas de reunión**: todas las reuniones de coordinación, decisiones de arquitectura y acuerdos del equipo se encuentran registradas cronológicamente en [`minutas_reunion.md`](https://github.com/AlejoMistra/TP-DSW/blob/master/minutas_reunion.md) dentro del repositorio `TP-DSW`.

---

## Resumen de pruebas automatizadas

| Suite | Repositorio | Herramientas | Resultado |
| --- | --- | --- | --- |
| **Unitarios Backend** | `Back-TP-DSW` (`src/**/*.test.ts`) | Vitest + `vitest-mock-extended` | **19 archivos · 153 tests pasados** |
| **Integración Backend** | `Back-TP-DSW` (`test/integration/`) | Vitest + Supertest | **3 archivos · 54 tests pasados** |
| **Unitarios Frontend** | `Front-TP-DSW` (`gym-frontend/src/`) | Vitest + Testing Library | **3 archivos · 24 tests pasados** |
| **End-to-End (E2E)** | `Front-TP-DSW` (`gym-frontend/e2e/`) | Playwright (Chromium) | **1 flujo completo (login + CRUD plan + persistencia)** |

Ver el detalle de comandos, cobertura y salida completa de consola en [**`TESTING.md`**](./TESTING.md).
