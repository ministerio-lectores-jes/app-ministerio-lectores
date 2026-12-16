-- Ministerios de apoyo: grupos (por ejemplo, Pastoral Juvenil) que cubren TODAS
-- las lecturas de algunas misas. No es una persona: el grupo decide qué jóvenes
-- leen. Se guarda su responsable y su celular para avisarle qué misas le tocan.
-- El nombre es el mismo texto que se escribe en horario_misa.grupo y misa.grupo.
create table if not exists ministerio_apoyo (
  id               uuid primary key default gen_random_uuid(),
  nombre           text not null unique check (length(trim(nombre)) between 1 and 60),
  responsable      text,
  celular          text,                       -- formato E.164, p. ej. +526561234567
  acepta_mensajes  boolean not null default false,
  activo           boolean not null default true,
  creado_en        timestamptz not null default now()
);
alter table ministerio_apoyo enable row level security;

-- Los grupos que ya se escribieron a mano en horarios o misas se dan de alta solos.
insert into ministerio_apoyo (nombre)
select distinct trim(grupo) from (
  select grupo from horario_misa where grupo is not null
  union select grupo from misa where grupo is not null
) g
where trim(grupo) <> ''
on conflict (nombre) do nothing;
