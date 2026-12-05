-- Esquema inicial del Ministerio de Lectores
-- Zona horaria de referencia: America/Ciudad_Juarez

create extension if not exists "pgcrypto";

-- ───────────────────────── Personas ─────────────────────────
create type tipo_persona as enum ('fijo', 'colaborador');
create type rol_app as enum ('lector', 'coordinacion', 'tesoreria', 'admin');

create table persona (
  id               uuid primary key default gen_random_uuid(),
  nombre           text not null,
  celular          text not null unique,          -- formato E.164, p. ej. +5216561234567
  tipo             tipo_persona not null default 'fijo',
  rol              rol_app not null default 'lector',
  cumpleanos       date,
  activo           boolean not null default true,
  acepta_mensajes  boolean not null default false, -- consentimiento explícito
  token_acceso     uuid not null default gen_random_uuid(), -- enlace personal sin contraseña
  creado_en        timestamptz not null default now()
);

-- ─────────────────── Horarios de misa (editables) ───────────────────
-- Horario base: "todos los domingos a las 9:00 en el templo principal".
-- Se edita desde la tabla de administración; vigente_desde/hasta permite
-- cambiar un horario a partir de cierta fecha sin perder el historial.
create table horario_misa (
  id              uuid primary key default gen_random_uuid(),
  dia_semana      smallint not null check (dia_semana between 0 and 6), -- 0 = domingo
  hora            time not null,
  lugar           text not null default 'Templo',
  lectores_requeridos smallint not null default 3,
  vigente_desde   date not null default current_date,
  vigente_hasta   date,
  activo          boolean not null default true,
  notas           text
);

-- ───────────────────── Celebraciones y misas ─────────────────────
create type tipo_celebracion as enum ('domingo', 'solemnidad', 'especial');

create table celebracion (
  id        uuid primary key default gen_random_uuid(),
  fecha     date not null,
  nombre    text not null,                 -- p. ej. "II Domingo de Adviento"
  ciclo     char(1) check (ciclo in ('A','B','C')),
  tipo      tipo_celebracion not null default 'domingo',
  unique (fecha, nombre)
);

-- Misa concreta de una fecha. Se genera a partir de horario_misa, pero la
-- hora y el lugar se pueden cambiar para esa fecha en particular.
create table misa (
  id              uuid primary key default gen_random_uuid(),
  celebracion_id  uuid not null references celebracion(id) on delete cascade,
  horario_id      uuid references horario_misa(id) on delete set null,
  inicia_en       timestamptz not null,
  lugar           text not null default 'Templo',
  cancelada       boolean not null default false,
  modificada      boolean not null default false -- true si difiere del horario base
);
create index on misa (inicia_en);

create type tipo_puesto as enum ('primera_lectura', 'salmo', 'segunda_lectura', 'preces', 'monicion');

create table puesto (
  id       uuid primary key default gen_random_uuid(),
  misa_id  uuid not null references misa(id) on delete cascade,
  tipo     tipo_puesto not null,
  unique (misa_id, tipo)
);

-- ───────────────────── Disponibilidad y asignación ─────────────────────
create table periodo_disponibilidad (
  id            uuid primary key default gen_random_uuid(),
  mes           date not null unique,        -- primer día del mes
  abre_en       timestamptz not null,
  cierra_en     timestamptz not null,
  cerrado       boolean not null default false
);

create table disponibilidad (
  persona_id    uuid not null references persona(id) on delete cascade,
  misa_id       uuid not null references misa(id) on delete cascade,
  puede         boolean not null,
  respondido_en timestamptz not null default now(),
  primary key (persona_id, misa_id)
);

create type estado_asignacion as enum ('asignada', 'confirmada', 'cancelada');

create table asignacion (
  id             uuid primary key default gen_random_uuid(),
  puesto_id      uuid not null unique references puesto(id) on delete cascade,
  persona_id     uuid not null references persona(id),
  estado         estado_asignacion not null default 'asignada',
  confirmado_en  timestamptz,
  creado_en      timestamptz not null default now()
);

-- ───────────────────────── Lecturas ─────────────────────────
create table lectura (
  id              uuid primary key default gen_random_uuid(),
  celebracion_id  uuid not null references celebracion(id) on delete cascade,
  tipo            tipo_puesto not null,
  cita            text not null,              -- p. ej. "Is 40, 1-5. 9-11"
  texto           text,                       -- solo con permiso escrito de la editorial
  fuente          text,
  revisado        boolean not null default false,
  unique (celebracion_id, tipo)
);

-- ───────────────────── Recordatorios y mensajes ─────────────────────
create type tipo_recordatorio as enum ('previo_15h', 'previo_1h');
create type estado_envio as enum ('pendiente', 'enviado', 'fallido', 'omitido');

create table recordatorio (
  id              uuid primary key default gen_random_uuid(),
  asignacion_id   uuid not null references asignacion(id) on delete cascade,
  tipo            tipo_recordatorio not null,
  programado_para timestamptz not null,       -- ya ajustado al horario de silencio
  estado          estado_envio not null default 'pendiente',
  enviado_en      timestamptz,
  error           text,
  unique (asignacion_id, tipo)
);
create index on recordatorio (estado, programado_para);

create table mensaje (
  id            uuid primary key default gen_random_uuid(),
  persona_id    uuid references persona(id) on delete set null,
  plantilla     text,
  wa_message_id text unique,
  direccion     text not null check (direccion in ('saliente', 'entrante')),
  estado        text,                         -- sent / delivered / read / failed
  cuerpo        jsonb,
  creado_en     timestamptz not null default now()
);

-- ───────────────────────── Avisos ─────────────────────────
create table aviso (
  id               uuid primary key default gen_random_uuid(),
  titulo           text not null,
  texto            text not null,
  destinatarios    text not null default 'todos', -- todos / fijos / colaboradores
  programado_para  timestamptz,
  enviado_en       timestamptz
);

-- ───────────────────────── Finanzas ─────────────────────────
create type tipo_movimiento as enum ('ingreso', 'egreso');

create table movimiento (
  id              uuid primary key default gen_random_uuid(),
  fecha           date not null default current_date,
  concepto        text not null,
  categoria       text,
  tipo            tipo_movimiento not null,
  monto           numeric(12,2) not null check (monto > 0),
  comprobante_url text,
  registrado_por  uuid references persona(id),
  creado_en       timestamptz not null default now()
);

create view saldo as
select coalesce(sum(case when tipo = 'ingreso' then monto else -monto end), 0)::numeric(12,2) as saldo
from movimiento;

-- ───────────────────────── Seguridad ─────────────────────────
-- Todas las tablas quedan cerradas por defecto; la app usa la service role
-- en el servidor. Las políticas por rol se agregan en la siguiente migración.
alter table persona enable row level security;
alter table horario_misa enable row level security;
alter table celebracion enable row level security;
alter table misa enable row level security;
alter table puesto enable row level security;
alter table periodo_disponibilidad enable row level security;
alter table disponibilidad enable row level security;
alter table asignacion enable row level security;
alter table lectura enable row level security;
alter table recordatorio enable row level security;
alter table mensaje enable row level security;
alter table aviso enable row level security;
alter table movimiento enable row level security;
