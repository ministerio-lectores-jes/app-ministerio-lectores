-- Santoral del día, tal como lo trae el calendario del misal mensual (p. ej. "Ss. Eligio y Eloy").
alter table dia_liturgico add column if not exists santoral text check (santoral is null or char_length(santoral) <= 120);
