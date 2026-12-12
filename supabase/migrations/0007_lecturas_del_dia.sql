-- Lecturas del día tomadas del misal mensual.
-- Cada mes se cargan con un archivo SQL aparte (no se guarda en este repositorio,
-- porque el texto de las lecturas tiene derechos de autor de la editorial).

-- Nombre y color litúrgico de cada día según el misal.
create table if not exists dia_liturgico (
  fecha   date primary key,
  nombre  text not null,
  color   text not null check (color in ('morado', 'rosa', 'blanco', 'verde', 'rojo')),
  fuente  text
);
alter table dia_liturgico enable row level security;

-- Lecturas de cada día. "misa" distingue días con varias misas propias
-- (Navidad: vigilia, noche, aurora y día); vacío para el resto.
create table if not exists lectura_dia (
  id        uuid primary key default gen_random_uuid(),
  fecha     date not null references dia_liturgico(fecha) on delete cascade,
  misa      text not null default '',
  orden     smallint not null,
  tipo      text not null check (tipo in ('primera', 'salmo', 'segunda', 'evangelio')),
  cita      text not null check (char_length(cita) between 1 and 120),
  texto     text,
  revisado  boolean not null default false,
  unique (fecha, misa, tipo)
);
alter table lectura_dia enable row level security;
create index if not exists lectura_dia_fecha on lectura_dia (fecha);

-- Ajustes generales de la app.
create table if not exists ajuste (
  clave  text primary key,
  valor  jsonb not null
);
alter table ajuste enable row level security;
-- Enviar el texto completo de las lecturas a los lectores: apagado hasta tener
-- permiso por escrito de la editorial del misal.
insert into ajuste (clave, valor) values ('enviar_texto_completo', 'false') on conflict do nothing;
