-- Calendario y asignaciones + Lector de misa fija.
--
-- 1. Nuevo tipo de integrante "Lector de misa fija": no pertenece al ministerio,
--    siempre lee en la misma misa (p. ej. domingo 8:00) y no participa en otras
--    misas ni en celebraciones especiales. No se le pide disponibilidad, salvo
--    que también lea entre semana.
-- 2. Cada persona decide si recibe los avisos generales del ministerio.
-- 3. Los puestos de cada misa ya no dependen de una lista fija: se numeran
--    (1, 2, 3…) y llevan un nombre editable ("Primera lectura", "Salmo"…), para
--    misas de 2, 3, 4 o hasta 7 lectores.

alter type tipo_integrante add value if not exists 'lector_misa_fija';

alter table persona
  add column misa_fija_horario_id uuid references horario_misa(id) on delete set null,
  add column lee_entre_semana boolean not null default false,
  add column recibe_avisos boolean not null default true;

-- ─────────────── Puestos numerados con nombre ───────────────
alter table puesto drop constraint if exists puesto_misa_id_tipo_key;
alter table puesto alter column tipo drop not null;
alter table puesto
  add column orden smallint,
  add column nombre text;

-- Si ya hubiera puestos, se numeran según su tipo.
update puesto set
  orden = case tipo
    when 'primera_lectura' then 1 when 'salmo' then 2 when 'segunda_lectura' then 3
    when 'preces' then 4 else 5 end,
  nombre = case tipo
    when 'primera_lectura' then 'Primera lectura' when 'salmo' then 'Salmo responsorial'
    when 'segunda_lectura' then 'Segunda lectura' when 'preces' then 'Oración de los fieles'
    else 'Moniciones' end
where orden is null;

alter table puesto
  alter column orden set not null,
  alter column nombre set not null,
  add constraint puesto_orden check (orden between 1 and 12),
  add constraint puesto_nombre check (char_length(nombre) between 1 and 40),
  add constraint puesto_misa_orden unique (misa_id, orden);

create index if not exists asignacion_persona on asignacion (persona_id);
