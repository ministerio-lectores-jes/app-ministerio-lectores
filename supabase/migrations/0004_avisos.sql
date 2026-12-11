-- Tablero de avisos: el aviso se escribe en la app, se elige a qué tipos de
-- integrante va y cuándo sale. Cada persona lo recibe por WhatsApp individual.

-- En lugar del texto 'todos / fijos / colaboradores' se guardan los tipos de integrante.
alter table aviso drop column destinatarios;
alter table aviso
  add column tipos       tipo_integrante[] not null default '{lector_integrante,lector_apoyo}',
  add column cancelado   boolean not null default false,
  add column creado_por  text,
  add column creado_en   timestamptz not null default now(),
  add constraint aviso_tipos_no_vacio check (cardinality(tipos) > 0),
  add constraint aviso_titulo_largo check (char_length(titulo) between 1 and 60),
  add constraint aviso_texto_largo check (char_length(texto) between 1 and 700);

-- "En cuanto se pueda" se guarda con la hora en que se escribió.
update aviso set programado_para = now() where programado_para is null;
alter table aviso alter column programado_para set not null;
create index on aviso (programado_para) where enviado_en is null and not cancelado;

-- Un renglón por persona que recibe el aviso. Se crean al momento de enviarlo,
-- con los integrantes activos que en ese momento aceptan mensajes.
create table aviso_envio (
  id             uuid primary key default gen_random_uuid(),
  aviso_id       uuid not null references aviso(id) on delete cascade,
  persona_id     uuid not null references persona(id) on delete cascade,
  estado         estado_envio not null default 'pendiente',
  enviado_en     timestamptz,
  wa_message_id  text,
  error          text,
  unique (aviso_id, persona_id)
);
create index on aviso_envio (estado);
alter table aviso_envio enable row level security;
