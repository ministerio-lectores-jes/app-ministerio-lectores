# App del Ministerio de Lectores

App web instalable (PWA) para organizar el Ministerio de Lectores: integrantes y roles,
horarios de misa editables, disponibilidad mensual, asignaciones y recordatorios
individuales por WhatsApp.

## Stack

- **Next.js** (App Router, TypeScript) — panel de administración y páginas para lectores.
- **Supabase** (Postgres) — base de datos. Esquema en `supabase/migrations/`.
- **WhatsApp Business Cloud API** (oficial de Meta) — mensajes con plantillas aprobadas.
- **Cron cada 10 minutos** (pg_cron + pg_net de Supabase) que llama `/api/cron/recordatorios` con `Authorization: Bearer CRON_SECRET`. El secreto vive en Supabase Vault (`cron_secret`), nunca en el repositorio.

## Reglas de recordatorios

Cada asignación genera dos recordatorios (`src/lib/recordatorios.ts`):

| Recordatorio | Cuándo | Horario de silencio |
|---|---|---|
| Previo 24 h (tipo `previo_15h` en la base, nombre histórico) | 24 horas antes de la misa | Si cae entre 10:00 p. m. y 7:00 a. m., se adelanta a las **9:00 p. m. anteriores** |
| Previo 1 h | 1 hora antes de la misa | Siempre se envía |

Si la asignación se hace tarde y la hora ya pasó, el aviso sale de inmediato mientras la
misa no haya empezado. Los mensajes llevan botones **Confirmo / No podré**.

Zona horaria: `America/Ciudad_Juarez` (respeta horario de verano).

## Horarios de misa

La tabla `horario_misa` guarda el horario base por día de la semana y se edita en
`/admin/misas`. Cuando un horario cambia a partir de una fecha, se cierra el anterior con
*vigente hasta* y se agrega uno nuevo. Para cambiar una sola fecha se edita la misa de ese
día (`misa.inicia_en`), sin tocar el horario base.

## Integrantes y acceso

- `/admin/personas` lista a los integrantes con buscador y filtros; `/admin/personas/nuevo` y
  `/admin/personas/[id]` son el formulario de alta y edición.
- Tipos: lector integrante, lector de apoyo, párroco, vicario, diácono y coordinador general de
  ministerios (los tres últimos solo si existen en la parroquia).
- Cumpleaños: día y mes obligatorios, año opcional (`cumple_dia`, `cumple_mes`, `cumple_anio`).
- El celular se guarda en formato E.164; si se escriben 10 dígitos se agrega `+52`.
- Solo entran a `/admin` los correos de la tabla `administrador`. Se inicia sesión con un enlace
  que llega por correo (Supabase Auth, sin contraseña). Para dar de alta a un administrador:
  `insert into administrador (correo, nombre) values ('correo@gmail.com', 'Nombre');`
- En Supabase > Authentication > URL Configuration, agregar `https://<dominio>/auth/confirmar`
  (y `http://localhost:3000/auth/confirmar` para desarrollo) en *Redirect URLs*.

## Disponibilidad mensual

`/admin/disponibilidad` muestra un mes (por defecto el siguiente). **Preparar el mes** crea las misas
desde los horarios (cada misa copia los lectores del horario; 24 y 25 de diciembre piden al menos 4)
y abre la disponibilidad con una fecha límite. Ahí mismo se cambia cuántos lectores necesita cada
misa, se cancela una misa, se agregan misas especiales (Nochebuena, Vigilia Pascual) y se ve quién
respondió y cuántos pueden en cada misa.

Cada lector integrante o de apoyo tiene un enlace personal `/disponibilidad/<token>` donde marca las
días en los que sí puede (no los horarios: esos los asigna la coordinación), con un comentario opcional. Mientras WhatsApp no esté conectado, el botón
**Enviar por WhatsApp** abre `wa.me` con el mensaje y el enlace ya escritos para mandarlo a mano.

## Lecturas especiales

Las lecturas de cada mes se cargan en `lectura_dia` (una fila por lectura, única por fecha, misa y orden):

- **Dos opciones:** van en la misma `cita`, separadas por ` o bien `. El recordatorio las muestra todas y sugiere
  preguntar al sacristán o al sacerdote cuál se eligió.
- **Vigilia Pascual:** `misa = 'Vigilia Pascual'`, tipo `lectura` (con `titulo` "Primera lectura"…) seguida de su
  `salmo`, y `epistola`. `omitible` marca las que se pueden quitar. En Calendario se elige cuáles se harán; un lector
  lleva cada lectura con su salmo. Al quitar una, su lector recibe un aviso (tabla `aviso_cambio`).
- **Secuencia:** tipo `secuencia`; `omitible = true` si ese día es opcional. En Calendario se agrega como una lectura más.
- `puesto.lectura_orden` liga al lector con la lectura por su número de `orden`: al recargar un mes hay que conservarlo.
- Las misas del sábado desde las 5 p. m. usan las lecturas del domingo. En vísperas de Navidad y de solemnidades la
  app pide elegir cuáles se usarán (`misa.lecturas_fecha`, `misa.lecturas_misa`). Ver `src/lib/lecturas-misa.ts`.

## Tablero de avisos

`/admin/avisos` lista los avisos; `/admin/avisos/nuevo` los crea. Cada aviso tiene título (60 letras),
texto (700 letras), los tipos de integrante a los que va dirigido y cuándo se envía (en cuanto se
guarde o en un día y hora de Juárez). Se puede editar o cancelar mientras no haya salido.

El cron de cada 5 minutos (`/api/cron/recordatorios`) también envía los avisos cuya hora ya llegó:
crea un renglón en `aviso_envio` por cada integrante activo que acepta mensajes y lo manda por
WhatsApp individual con la plantilla `aviso_lectores`. No envía en el horario de silencio
(10 p. m. a 7 a. m.) ni mientras WhatsApp no esté configurado; esos avisos esperan.

## Color según el tiempo litúrgico

La barra y los botones toman el color del tiempo litúrgico de hoy (`src/lib/tiempo-liturgico.ts`):
morado en Adviento y Cuaresma, rosa en Gaudete y Laetare, dorado (blanco litúrgico) en Navidad,
Triduo y Pascua, rojo en Ramos, Viernes Santo y Pentecostés, y verde en Tiempo Ordinario. Usa la
Epifanía de México (domingo entre el 2 y el 8 de enero). Más adelante, el color de cada día que
indique el misal tendrá prioridad sobre el calculado (fiestas como el 8 y el 12 de diciembre).

## Publicación

La app se publica en **Netlify** (plan gratuito) desde la rama `main`: cada cambio fusionado se
publica solo en `https://app-ministerio-lectores.netlify.app`. Netlify detecta Next.js sin
configuración extra. El plan gratuito solo construye repositorios de organización si son
públicos; el repositorio no guarda llaves ni datos, que viven en Netlify y en Supabase.

Variables de entorno en Netlify (Project configuration > Environment variables):
`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (publishable key),
`SUPABASE_SERVICE_ROLE_KEY` (secret key, marcada como secreta) y `APP_TIMEZONE`. Las de WhatsApp
y `CRON_SECRET` se agregan al conectar Meta.

## Desarrollo

```bash
cp .env.example .env.local   # llenar credenciales
npm install
npm test                     # pruebas de recordatorios y horarios
npm run dev
```

## Envío automático por WhatsApp

Plantillas aprobadas en Meta (es_MX), nombres en `src/lib/envio-whatsapp.ts`:

| Plantilla | Cuándo sale |
|---|---|
| `recordatorio_lectura_v2` | Recordatorios 24 h y 1 h antes, con «Leerán contigo: …», la cita de su lectura y botones *Confirmo* / *No podré* |
| `invitacion_disponibilidad` | Botón «Enviar» del paso 2 de Disponibilidad (botón URL dinámica = token) |
| `recordatorio_disponibilidad` | Botón «Recordar» y, automático, una vez 4 días antes del cierre a quien no respondió (9 a. m. a 9 p. m.) |
| `pedir_ayuda_lectura` | Paso 3 de Disponibilidad; botones *Sí puedo* / *No puedo* |
| `aviso_lectores` | Tablero de avisos, y aviso a quien se queda sin lectura (Vigilia Pascual, Secuencia) |

El webhook (`/api/whatsapp/webhook`) atiende los botones: *Confirmo* confirma, *No podré* deja el
puesto como «No podrá» y cancela sus recordatorios, *Sí puedo* asigna (ya confirmado) el primer puesto
libre de la misa. A cada botón se contesta con un texto corto (permitido dentro de las 24 h).
Solo se envía por la API a quien tiene `acepta_mensajes`; a los demás se les sigue escribiendo
con `wa.me` desde el celular del administrador.

## Plantillas de WhatsApp (textos originales)

- `recordatorio_lectura` (Utilidad): «Hola {{1}}, te escribimos del Ministerio de Lectores para recordarte que te toca proclamar la *{{2}}* el {{3}} a las {{4}} en {{5}}. Por favor confirma tu asistencia con uno de los botones de abajo. ¡Gracias por tu servicio!» con botones *Confirmo* / *No podré*.
- `aviso_lectores` (Utilidad): «Hola {{1}}, te compartimos un aviso del Ministerio de Lectores de la parroquia:\n\n*{{2}}*\n{{3}}\n\nSi tienes dudas, comunícate con la coordinación. Dios te bendiga.» ({{3}} llega sin saltos de línea; los renglones se unen con « · »).

## Fases

1. **MVP** — integrantes, horarios, disponibilidad por enlace, asignación y recordatorios.
2. Lecturas del misal (solo cita bíblica hasta tener permiso escrito de la editorial), avisos y cumpleaños, suplentes.
3. Finanzas con consulta por mensaje.
