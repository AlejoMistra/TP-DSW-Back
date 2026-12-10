# Propuesta del Proyecto — Sistema de Gestión de Gimnasio

Este documento resume y referencia la propuesta oficial del Trabajo Práctico de **Desarrollo de Software (DSW)**, alojada en el repositorio central del equipo:

- **Propuesta original**: [`AlejoMistra/TP-DSW — proposal.md`](https://github.com/AlejoMistra/TP-DSW/blob/master/proposal.md)
- **Minutas de reunión**: [`AlejoMistra/TP-DSW — minutas_reunion.md`](https://github.com/AlejoMistra/TP-DSW/blob/master/minutas_reunion.md)

---

## Integrantes

- **53796** — Alodi, Milton (com 301)
- **54483** — Borda, Iael (com 301)
- **54449** — Martinez, Ramiro (com 301)
- **52665** — Mistraletti, Alejo (com 303)

## Repositorios y Seguimiento

- **Backend**: [`AlejoMistra/Back-TP-DSW`](https://github.com/AlejoMistra/Back-TP-DSW) · [Pull Requests](https://github.com/AlejoMistra/Back-TP-DSW/pulls) · [Issues](https://github.com/AlejoMistra/Back-TP-DSW/issues)
- **Frontend**: [`AlejoMistra/Front-TP-DSW`](https://github.com/AlejoMistra/Front-TP-DSW) · [Pull Requests](https://github.com/AlejoMistra/Front-TP-DSW/pulls) · [Issues](https://github.com/AlejoMistra/Front-TP-DSW/issues)
- **Repositorio de propuesta y minutas**: [`AlejoMistra/TP-DSW`](https://github.com/AlejoMistra/TP-DSW)

---

## Tema y Descripción

**MyGymManager** es un sistema web de gestión integral para gimnasios que soporta tres roles diferenciados (`ADMIN`, `INSTRUCTOR` y `MEMBER`):

- **Administración (`ADMIN`)**: alta y gestión de socios, instructores, planes de membresía, membresías, cobros presenciales, recordatorios de vencimiento por email y programación de clases individuales o recurrentes.
- **Instructores (`INSTRUCTOR`)**: gestión del catálogo de ejercicios, creación y parametrización de rutinas de entrenamiento y consulta de sus sesiones asignadas.
- **Socios (`MEMBER`)**: consulta del estado de membresía e historial de pagos, renovación online con Mercado Pago (Checkout Pro), exploración de rutinas por dificultad y reserva/cancelación de cupos en clases grupales en tiempo real.

---

## Modelo de Datos (Sincronizado con `prisma/schema.prisma`)

El diagrama refleja las entidades implementadas actualmente en [`prisma/schema.prisma`](../prisma/schema.prisma). Todas las entidades cuentan con `createdAt`, `updatedAt` y `deletedAt` (soft delete).

```mermaid
classDiagram

class User {
  +int id
  +string email
  +string? passwordHash
  +AccountStatus accountStatus
  +UserRole role
  +boolean isActive
  +int failedLoginAttempts
  +DateTime? lockedUntil
  +DateTime? lastLoginAt
}

class Member {
  +int id
  +string name
  +string surname
  +string? phone
  +docType docType
  +string docNumber
  +DateTime birthDate
  +Status status
  +int userId
}

class Instructor {
  +int id
  +string name
  +string surname
  +string? phone
  +docType docType
  +string docNumber
  +DateTime joinDate
  +int userId
}

class MembershipPlan {
  +int id
  +string name
  +string? description
  +float price
  +int durationDays
}

class Membership {
  +int id
  +DateTime startDate
  +DateTime endDate
  +MembershipStatus status
  +DateTime? lastExpirationNoticeSentAt
  +int memberId
  +int membershipPlanId
}

class Payment {
  +int id
  +Decimal amount
  +PaymentMethod method
  +PaymentStatus status
  +string? externalReference
  +string? gatewayOrderId
  +string? gatewayPaymentId
  +DateTime paymentDate
  +DateTime periodStart
  +DateTime periodEnd
  +int membershipId
}

class ClassSchedule {
  +int id
  +string name
  +string? description
  +ClassCategory category
  +int maxCapacity
  +int durationMinutes
}

class ClassSession {
  +int id
  +int classScheduleId
  +int? instructorId
  +int? recurrenceId
  +DateTime date
  +string startTime
  +int remainingCapacity
  +ClassStatus status
}

class ClassSessionRecurrence {
  +int id
  +string? daysOfWeek
  +DateTime startDate
  +DateTime endDate
}

class ClassBooking {
  +int id
  +int memberId
  +int classSessionId
  +DateTime bookingDate
  +ClassBookingStatus status
}

class Exercise {
  +int id
  +string name
  +string? description
  +string muscleGroup
  +DifficultyLevelExercise difficultyLevel
}

class Routine {
  +int id
  +string name
  +string? description
  +DifficultyLevelExercise difficulty
  +int instructorId
}

class RoutineExercise {
  +int id
  +int routineId
  +int exerciseId
  +int? order
  +int? reps
  +int? sets
  +float? weight
  +string? notes
}

User "1" --> "0..1" Member : profile
User "1" --> "0..1" Instructor : profile

Member "1" --> "0..1" Membership : has
Membership "0..*" --> "1" MembershipPlan : corresponds to
Membership "1" --> "0..*" Payment : records

Member "1" --> "0..*" ClassBooking : makes
ClassSession "1" --> "0..*" ClassBooking : has

ClassSchedule "1" --> "0..*" ClassSession : generates
Instructor "0..1" --> "0..*" ClassSession : teaches
ClassSessionRecurrence "0..1" --> "0..*" ClassSession : groups

Instructor "1" --> "0..*" Routine : creates
Routine "1" --> "0..*" RoutineExercise : contains
Exercise "1" --> "0..*" RoutineExercise : appears in
```

---

## Alcance Funcional Implementado

Para el detalle completo de los requerimientos de regularidad, aprobación directa y alcance adicional voluntario, ver la [propuesta original en `TP-DSW/proposal.md`](https://github.com/AlejoMistra/TP-DSW/blob/master/proposal.md#alcance-funcional).

Resumen de funcionalidades cubiertas en este backend:

- **CRUDs simples y dependientes**: `User`, `Member`, `Instructor`, `MembershipPlan`, `Membership`, `Payment`, `ClassSchedule`, `ClassSession` (individuales y recurrentes), `ClassBooking`, `Exercise`, `Routine` y `RoutineExercise`.
- **Casos de uso principales**:
  - Alta de socio con asignación inicial de plan y creación de membresía.
  - Activación de cuenta (`PRE_AUTH`) y autenticación JWT con control de acceso basado en roles (`RBAC`).
  - Reserva y cancelación de cupos en sesiones de clase con control transaccional de vacantes en tiempo real.
  - Creación y gestión de rutinas parametrizadas por nivel de dificultad.
  - Registro de pagos presenciales y renovación automática del período de membresía.
- **Alcance adicional voluntario**:
  - Listado de actividades del día con cupos e inscriptos, y listado de membresías próximas a vencer (7 días).
  - Integración con **Mercado Pago (Checkout Pro + Webhooks)**.
  - Envío de **recordatorios de vencimiento por email** con Nodemailer SMTP.
