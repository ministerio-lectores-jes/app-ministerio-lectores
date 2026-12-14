-- Cuándo se le envió (o recordó) a cada lector la invitación de disponibilidad del mes.
-- Sirve para mostrar "Enviar" o "Recordar" en la pantalla de Disponibilidad.
create table if not exists invitacion_disponibilidad (
  periodo_id  uuid not null references periodo_disponibilidad(id) on delete cascade,
  persona_id  uuid not null references persona(id) on delete cascade,
  enviado_en  timestamptz not null default now(),
  veces       smallint not null default 1,
  primary key (periodo_id, persona_id)
);
alter table invitacion_disponibilidad enable row level security;
