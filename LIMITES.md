# Límites gratis de BATMON CROWD

Revisado el 30/11/2026. Los límites salen de las páginas de cada servicio; **los consumos son estimaciones** (no se midió el uso real). Comparar cada mes con el panel de Supabase y de Render.

## La app está llegando a su límite gratis cuando…

Mirar una vez por semana. Avisar y actuar al **80 %**.

| Señal | Límite gratis | Actuar al llegar a | Dónde se ve |
|---|---|---|---|
| Fotos y videos guardados | 1 GB | 800 MB | Supabase → Organization → Usage → Storage |
| Base de datos | 500 MB | 400 MB | Supabase → Usage → Database size |
| Transferencia de Supabase | 5 GB al mes (+5 GB desde caché) | 4 GB | Supabase → Usage → Egress |
| Transferencia de la web | 5 GB al mes | 4 GB | Render → Billing / Usage |
| Publicaciones de la web | 500 minutos al mes | 400 | Render → Billing / Usage |

Qué pasa si se supera: Supabase avisa por correo, da un plazo y después restringe el proyecto (solo lectura o errores) hasta el mes siguiente o hasta pasar a un plan pago. Render, sin tarjeta registrada, suspende los servicios gratis hasta el mes siguiente.

## Límites por servicio

| Servicio | Plan gratis | Plan pago |
|---|---|---|
| Supabase | 500 MB de base; 1 GB de archivos; 5 GB + 5 GB de transferencia; archivos de hasta 50 MB; 50 000 usuarios activos al mes; 500 000 llamadas a funciones; 2 proyectos; **sin copias de seguridad**; se pausa tras 1 semana sin actividad | Pro, 25 USD/mes: 8 GB de base, 100 GB de archivos, 250 GB + 250 GB de transferencia, copias diarias (7 días) |
| Render (sitio estático) | 5 GB de transferencia y 500 minutos de construcción al mes | 0,15 USD por GB extra |
| GitHub Actions | Gratis en repositorios públicos. Las tareas programadas **se desactivan tras 60 días sin actividad** en el repositorio | — |
| Mapa OpenStreetMap | Sin cifra fija; uso moderado, con atribución, sin descargas masivas; pueden bloquear | — |
| Buscador Nominatim | Máximo 1 consulta por segundo; prohibido autocompletar | — |
| Buscador Photon | Uso razonable; frenan si se abusa | — |
| Mapa oscuro CARTO | **Pide clave desde el 25/09/2026** (gratis: 1 millón de imágenes al mes en uso comercial) | 500 USD/mes sobre eso |
| OpenTopoMap, Esri satélite, rutas `routing.openstreetmap.de` | Sin garantía de servicio. Condiciones de Esri y de las rutas: sin verificar | — |
| Google Fonts y acceso con Google | Sin costo para este uso | — |

La pausa de Supabase la evita `.github/workflows/keepalive.yml` (funcionando al 28/11/2026). Si pasan 60 días sin cambios en el repositorio, hay que reactivarlo en la pestaña Actions.

## Cuándo se acabaría

Supuestos por socio activo al mes: 8 fotos de 0,3 MB, 1 comprobante de 0,2 MB, 150 fotos vistas, 13 carreras con GPS de unos 5 km (60 kB cada una en la base).

| Socios activos | Archivos 1 GB, sin videos | Archivos, con 1 video de 15 MB por socio | Base 500 MB | Transferencia Supabase por mes, sin videos |
|---|---|---|---|---|
| 10 | unos 3 años | unos 6 meses | unos 5 años | 0,6 GB (bien) |
| 50 | 7 a 8 meses | 1 mes | 11 meses | 3 GB (cerca) |
| 100 | 4 meses | menos de 1 mes | 6 meses | 6 GB (**se pasa**) |
| 300 | 5 semanas | menos de 1 mes | 2 meses | 18 GB (**se pasa**) |

- **Transferencia de Supabase:** el límite llega cerca de **80 socios activos** sin videos, o de **25** si cada uno mira además 10 videos de 15 MB al mes.
- **Web (Render):** una visita completa a la portada pesa unos 4 MB: caben unas **1 200 al mes** (más si no bajan hasta el final). La app guarda sus archivos en el teléfono y gasta poco: unos 1–2 MB por socio al mes.
- **Funciones y usuarios:** muy lejos del límite.

## Cómo no llegar

Ya hecho: fotos reducidas antes de subir (1440 px), ejercicios también; el teléfono guarda las fotos y reutiliza su dirección 6 horas; las lecturas repetidas de la base se reutilizan 30 segundos; cada ruta se guarda una sola vez y con menos decimales; imágenes de la web más livianas.

Por decidir, de mayor a menor efecto:

1. **Videos:** es lo que más gasta. Quitarlos, o limitarlos a 10 MB (hoy 30 MB).
2. Borrar los comprobantes de pagos aprobados con más de 6 meses.
3. Guardar menos puntos por ruta (la base duraría varias veces más).
4. Con socios que pagan, pasar a Supabase Pro: es lo que da copias de seguridad.

Las fotos y rutas ya guardadas no cambian.

## Fuentes

- https://supabase.com/pricing
- https://supabase.com/docs/guides/storage/serving/bandwidth
- https://supabase.com/docs/guides/platform/billing-faq
- https://render.com/pricing y https://render.com/docs/free
- https://docs.github.com/en/actions/managing-workflow-runs-and-deployments/managing-workflow-runs/disabling-and-enabling-a-workflow
- https://operations.osmfoundation.org/policies/tiles/ y /nominatim/
- https://docs.carto.com/faqs/carto-basemaps
- https://photon.komoot.io/ y https://opentopomap.org/about
