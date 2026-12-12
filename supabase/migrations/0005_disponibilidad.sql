-- Disponibilidad mensual: la app genera las misas del mes desde los horarios,
-- cada misa guarda cuántos lectores necesita y cada lector marca desde su
-- enlace personal en cuáles puede leer.

-- Cuántos lectores necesita esta misa en particular (se copia del horario y se
-- puede cambiar para fechas especiales como Navidad o la Vigilia Pascual).
alter table misa
  add column lectores_requeridos smallint not null default 2,
  add constraint misa_lectores check (lectores_requeridos between 1 and 12);

-- Evita duplicar una misa si el mes se vuelve a generar.
create unique index misa_unica on misa (inicia_en, lugar);

-- Las misas entre semana se agrupan en celebraciones de tipo "entre_semana".
alter type tipo_celebracion add value if not exists 'entre_semana';

-- Quién ya respondió (aunque no pueda en ninguna misa).
create table respuesta_disponibilidad (
  periodo_id     uuid not null references periodo_disponibilidad(id) on delete cascade,
  persona_id     uuid not null references persona(id) on delete cascade,
  comentario     text check (char_length(comentario) <= 300),
  respondido_en  timestamptz not null default now(),
  primary key (periodo_id, persona_id)
);
alter table respuesta_disponibilidad enable row level security;
