-- Lecturas especiales: dos opciones ("o bien"), Vigilia Pascual con número variable
-- de lecturas y Secuencia. Correr ANTES de publicar el código que la usa.
-- No borra datos y se puede correr otra vez sin problema.
begin;

-- 1. Lecturas: las opciones van en la misma cita, separadas por " o bien ".
alter table lectura_dia
  add column if not exists titulo   text,                          -- p. ej. "Tercera lectura" en la Vigilia Pascual
  add column if not exists omitible boolean not null default false; -- el sacerdote puede quitarla
alter table lectura_dia drop constraint if exists lectura_dia_cita_check;
alter table lectura_dia add constraint lectura_dia_cita_check check (char_length(cita) between 1 and 250);
alter table lectura_dia drop constraint if exists lectura_dia_titulo_check;
alter table lectura_dia add constraint lectura_dia_titulo_check check (titulo is null or char_length(titulo) between 1 and 40);
alter table lectura_dia drop constraint if exists lectura_dia_tipo_check;
alter table lectura_dia add constraint lectura_dia_tipo_check
  check (tipo in ('primera', 'salmo', 'segunda', 'secuencia', 'lectura', 'epistola', 'evangelio'));

-- La Vigilia tiene varias lecturas y salmos; Ramos, dos evangelios. Lo único es el orden.
alter table lectura_dia drop constraint if exists lectura_dia_fecha_misa_tipo_key;
alter table lectura_dia drop constraint if exists lectura_dia_fecha_misa_orden_key;
alter table lectura_dia add constraint lectura_dia_fecha_misa_orden_key unique (fecha, misa, orden);

-- 2. Qué lecturas usa cada misa, si no son las que la app propone (p. ej. la misa
--    del sábado por la tarde usa las del domingo). Vacío = las que propone la app.
alter table misa
  add column if not exists lecturas_fecha date,
  add column if not exists lecturas_misa  text;

-- 3. Cada puesto puede ligarse a una lectura del día por su número de orden
--    (no por su id, porque al volver a cargar el mes los ids cambian).
alter table puesto add column if not exists lectura_orden smallint;
-- El margen arriba de 12 solo se usa un instante, al reacomodar los puestos.
alter table puesto drop constraint if exists puesto_orden;
alter table puesto add constraint puesto_orden check (orden between 1 and 12 or orden between 101 and 112);

-- 4. Aviso a quien tenía una lectura que ya no se hará.
create table if not exists aviso_cambio (
  id             uuid primary key default gen_random_uuid(),
  misa_id        uuid not null references misa(id) on delete cascade,
  persona_id     uuid not null references persona(id) on delete cascade,
  texto          text not null check (char_length(texto) between 1 and 700),
  estado         estado_envio not null default 'pendiente',
  creado_en      timestamptz not null default now(),
  enviado_en     timestamptz,
  wa_message_id  text,
  error          text
);
create index if not exists aviso_cambio_pendiente on aviso_cambio (creado_en) where estado = 'pendiente';
create index if not exists aviso_cambio_misa on aviso_cambio (misa_id);
alter table aviso_cambio enable row level security;

-- Cambia las lecturas de una misa en un solo paso (todo o nada): quita los puestos que ya
-- no van, reacomoda los que siguen con su lector y su confirmación, agrega los nuevos y
-- deja anotados los avisos.
create or replace function guardar_lecturas_misa(p_misa uuid, p_filas jsonb, p_avisos jsonb default '[]')
returns void language plpgsql set search_path = public as $$
begin
  delete from puesto where misa_id = p_misa
    and id not in (select (f->>'id')::uuid from jsonb_array_elements(p_filas) f where f->>'id' is not null);
  update puesto set orden = orden + 100 where misa_id = p_misa;
  update puesto p
    set orden = (f->>'orden')::smallint, nombre = f->>'nombre', lectura_orden = (f->>'lectura_orden')::smallint
    from jsonb_array_elements(p_filas) f
    where p.misa_id = p_misa and p.id = (f->>'id')::uuid;
  insert into puesto (misa_id, orden, nombre, lectura_orden)
    select p_misa, (f->>'orden')::smallint, f->>'nombre', (f->>'lectura_orden')::smallint
    from jsonb_array_elements(p_filas) f where f->>'id' is null;
  update misa set lectores_requeridos = jsonb_array_length(p_filas) where id = p_misa;
  insert into aviso_cambio (misa_id, persona_id, texto, estado)
    select p_misa, (a->>'persona_id')::uuid, a->>'texto', (a->>'estado')::estado_envio
    from jsonb_array_elements(p_avisos) a;
end $$;
revoke execute on function guardar_lecturas_misa(uuid, jsonb, jsonb) from public, anon, authenticated;
grant execute on function guardar_lecturas_misa(uuid, jsonb, jsonb) to service_role;

commit;

-- Para que la app vea los cambios de inmediato.
notify pgrst, 'reload schema';
