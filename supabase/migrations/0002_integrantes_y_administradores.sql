-- Integrantes con los tipos que usa el ministerio, cumpleaños con año opcional
-- y lista de administradores que pueden entrar a la app.

-- ─────────────── Tipos de integrante ───────────────
create type tipo_integrante as enum (
  'lector_integrante',    -- pertenece al ministerio
  'lector_apoyo',         -- de otro ministerio, apoya en las lecturas
  'parroco',
  'vicario',
  'diacono',
  'coordinador_general'   -- coordinador general de ministerios
);

alter table persona alter column tipo drop default;
alter table persona
  alter column tipo type tipo_integrante
  using (case tipo::text when 'colaborador' then 'lector_apoyo' else 'lector_integrante' end)::tipo_integrante;
alter table persona alter column tipo set default 'lector_integrante';
drop type tipo_persona;

-- ─────────────── Cumpleaños: día y mes obligatorios, año opcional ───────────────
alter table persona
  add column cumple_dia  smallint,
  add column cumple_mes  smallint,
  add column cumple_anio smallint;

update persona
set cumple_dia  = extract(day from cumpleanos),
    cumple_mes  = extract(month from cumpleanos),
    cumple_anio = extract(year from cumpleanos)
where cumpleanos is not null;

alter table persona drop column cumpleanos;

alter table persona
  add constraint persona_cumple_mes check (cumple_mes between 1 and 12),
  add constraint persona_cumple_dia check (
    cumple_dia between 1 and case
      when cumple_mes = 2 then 29
      when cumple_mes in (4, 6, 9, 11) then 30
      else 31 end
  ),
  add constraint persona_cumple_anio check (cumple_anio is null or cumple_anio between 1900 and 2100);

-- Al aplicar esta migración la tabla persona aún está vacía. Si hubiera
-- registros sin cumpleaños, habría que completarlos antes de esta línea.
alter table persona alter column cumple_dia set not null, alter column cumple_mes set not null;

-- ─────────────── Administradores de la app ───────────────
-- Solo los correos de esta tabla pueden iniciar sesión en /admin.
-- Alta: insert into administrador (correo, nombre) values ('correo@gmail.com', 'Nombre');
create table administrador (
  id         uuid primary key default gen_random_uuid(),
  correo     text not null unique check (correo = lower(correo)),
  nombre     text not null,
  activo     boolean not null default true,
  creado_en  timestamptz not null default now()
);
alter table administrador enable row level security;
