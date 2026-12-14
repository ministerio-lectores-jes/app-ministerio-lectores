-- Misas cuyas lecturas las cubre otro grupo de la parroquia (Pastoral Juvenil, etc.).
-- En el horario queda como valor de siempre; en cada misa se puede cambiar solo ese día.
-- Esas misas no piden disponibilidad, no cuentan como faltantes y no mandan recordatorios.
alter table horario_misa add column if not exists grupo text
  check (grupo is null or char_length(grupo) between 1 and 60);
alter table misa add column if not exists grupo text
  check (grupo is null or char_length(grupo) between 1 and 60);
