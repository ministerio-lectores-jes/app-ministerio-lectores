-- Nombre con el que se conoce a la persona (p. ej. "Mary"). Obligatorio.
-- Se usa en el saludo de los mensajes de WhatsApp en lugar del nombre completo.
alter table persona add column apodo text;
-- Si ya hubiera registros, se llena con su primer nombre para poder exigirlo.
update persona set apodo = split_part(nombre, ' ', 1) where apodo is null;
alter table persona
  alter column apodo set not null,
  add constraint persona_apodo check (char_length(apodo) between 1 and 40);
