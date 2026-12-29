# bruma — el humo de tu barrio, hora por hora

**[Read in English (`README.md`)](README.md)**

> **En emergencias ambientales y temas de salud mandan siempre las fuentes oficiales:** pronóstico y episodios de hoy en [airechile.mma.gob.cl](https://airechile.mma.gob.cl/), mediciones en vivo en [sinca.mma.gob.cl](https://sinca.mma.gob.cl/) y orientación médica en **Salud Responde (`600 360 7777`)** o [minsal.cl](https://www.minsal.cl/). `bruma` no reemplaza los avisos oficiales.

![Captura real de bruma mostrando las indicaciones oficiales para esta noche, la advertencia de empate del modelo y el mapa de la noche de ejemplo en Temuco y Padre Las Casas](docs/screenshot.png)

## Qué problema de la gente busca resolver

En ciudades de valle del sur de Chile, como Temuco y Padre Las Casas, las noches frías de invierno bajan aire helado al fondo del valle y atrapan el humo fino de miles de estufas a leña. Si abres la ventana a mala hora, llenas la casa de humo; si no ventilas nunca, adentro se juntan humedad y aire encerrado.

Los pronósticos oficiales cubren comunas o macrozonas enteras, y en un teléfono lento o con mala señal cuesta reunir en segundos el aviso del día, las recomendaciones oficiales de salud y una hoja clara para pegar en una escuela, junta de vecinos o consultorio. `bruma` junta hoy esa guía oficial inmediata sin conexión y construye, a código abierto, un modelo físico para estimar cómo se mueve el humo dentro del valle—sin ocultar cuando el modelo todavía no supera a métodos simples.

## Cómo se usa en tres pasos

1. **Mira primero qué hacer esta noche (arriba del todo):** revisa los enlaces directos al aviso oficial del Ministerio del Medio Ambiente ([airechile.mma.gob.cl](https://airechile.mma.gob.cl/)) y a las estaciones en vivo ([SINCA](https://sinca.mma.gob.cl/index.php/region/index/id/IX)), lee las citas textuales de salud y calefacción en `humo.html` (o imprime en una página `hoja.html`), y llama a Salud Responde (`600 360 7777`) si alguien se siente mal.
2. **Explora la noche de ejemplo en el mapa (sin conexión tras la primera visita):** mueve la hora, busca tu barrio, prueba *«Mover el viento»* (que corre el motor físico directamente en tu teléfono) o *«¿Y si cambian 1 de cada 10 estufas?»*. Todas las cifras de esa noche están rotuladas como **ejemplo inventado**, porque no hay permiso abierto para redistribuir las mediciones de SINCA.
3. **Revisa el marcador honesto antes de creerle al modelo:** abre *«Qué tan confiable es»* (`confianza.html`), donde se publica cómo le fue al modelo frente a métodos simples, gane, empate o pierda.

Para abrir la página o correr todas las verificaciones en tu computador:

```sh
cd web && npm ci && npm run dev   # abre la página en http://127.0.0.1:5173
./ci.sh                           # ejecuta todas las pruebas de Rust, WASM y navegador
```

## Qué tan confiable es hoy (con lo malo igual de visible que lo bueno)

Hoy **nuestro modelo no predice mejor que métodos simples**. Por eso la página lo advierte en letra grande y **no da consejos por barrio**. Todas las cifras siguientes vienen de los informes reproducibles en `docs/`:

- **Invierno 2025 en Temuco y Padre Las Casas — empate, no victoria ([`docs/bench-results-2025.md`](docs/bench-results-2025.md)):**
  - En `90` noches de evaluación (`4412` horas-estación, tras ajustar un solo multiplicador por método en otras `91` noches / `4549` horas-estación; invierno de calibración, no prueba ciega), `bruma` (candidato B) obtiene un error típico (RMSE) de **`56,7` µg/m³** (`0,25` de CSI en horas malas), empatado estadísticamente (remuestreo de `10.000` noches completas al `95 %`) con **CAMS × factor por hora (`56,8` µg/m³)**, **repetir lo de ayer (`57,1` µg/m³)**, **promedio por hora (`58,4` µg/m³)** y **CAMS (`59,2` µg/m³)**.
  - **Resultado malo — sin factor multiplicativo ajustado, los rivales simples ganan:** `bruma` sube a **`66,0` µg/m³** de error, peor que CAMS × factor por hora (**`57,4` µg/m³**), el promedio por hora (**`57,9` µg/m³**) y repetir lo de ayer (**`62,7` µg/m³**).
  - **Resultado malo — avisando horas malas fallan todos:** el índice de éxito crítico (CSI) más alto de toda la comparación es solo **`0,34`** ([`docs/bench-results-2025.md`](docs/bench-results-2025.md)).
- **Falla después del amanecer en noches calmas ([`docs/calm-nights.md`](docs/calm-nights.md)):**
  - **Resultado malo:** en aire quieto y cielo despejado (`4` h de diagnóstico en caja plana), el piso del techo nocturno (`20` m frente a `100` o `200` m con nubes) y la fricción mínima (`0,05` m/s) aprietan el humo matinal contra el suelo (**`835` µg/m³** con techo de `20` m frente a **`489` µg/m³** con `100` m), exagerando la mañana mientras la noche suele quedarse corta.
- **Invierno de prueba 2026 sellado ([`docs/test-winter.md`](docs/test-winter.md)):**
  - Los archivos de `2026` están sellados con SHA-256 para evaluar el modelo una sola vez. **Límite declarado:** antes de crear el sello ya se habían mirado conteos, promedios por noche y la noche del `18` de mayo de `2026` al elegir un episodio ([`docs/test-winter.md`](docs/test-winter.md)).
- **Experimentos reales con trazador en terreno plano:**
  - **Project Prairie Grass (`68` corridas, `340` arcos de `50` a `800` m — [`docs/validation/prairie-grass.md`](docs/validation/prairie-grass.md), [`docs/validation/stable-nights.md`](docs/validation/stable-nights.md), [`docs/validation/vertical-mixing.md`](docs/validation/vertical-mixing.md), [`docs/validation/gaussian-decomposition.md`](docs/validation/gaussian-decomposition.md)):**
    - *Lo bueno:* al incorporar meandro horizontal (`30` s, $\sigma_v \ge 0{,}2$ m/s) y escala vertical $\times 1{,}5$ elegidos en los `75` arcos estables impares y probados una vez en los `95` pares, la fracción dentro de un factor de dos (`FAC2`) sube en ancho lateral de **`0,52` a `0,88`** (pluma gaussiana de Briggs **`0,78`**), en máximo del arco de **`0,37` a `0,80`** (gaussiana **`0,63`**) y en concentración integrada a **`0,95`** (razón mediana a `800` m de **`1,52` a `1,12`**). En los `170` arcos estables, `bruma` y la gaussiana a `2` m empatan en `FAC2` (**`0,92`**).
    - *Lo malo:* en esos mismos `170` arcos estables ([`docs/validation/gaussian-decomposition.md`](docs/validation/gaussian-decomposition.md)), la pluma gaussiana simple sigue teniendo menor error cuadrático normalizado (**`NMSE` `0,47` contra `0,80`** de `bruma`) por casos muy estables donde el modelo se pasa.
  - **Green Glow (`26` noches estables, `76` arcos a `200`, `800` y `1600` m, sin ajustar nada ahí — [`docs/validation/green-glow.md`](docs/validation/green-glow.md)):**
    - *Lo bueno:* en dosis integrada transversal, `FAC2` sube de **`0,51` a `0,71`** (sobre **`0,61`** de la gaussiana) y en máximo del arco a **`0,34`** (gaussiana **`0,33`**).
    - *Lo malo:* en ancho lateral $\sigma_y$ la gaussiana simple sigue arriba (**`FAC2` `0,62` contra `0,57`** de `bruma`), y ambos modelos quedan altos cerca de **`3` veces** (`FB` **`-0,57`** y **`-0,72`**) porque ninguno descuenta el depósito del trazador.
- **Ruido estadístico y costo de cómputo ([`docs/sampling.md`](docs/sampling.md), [`docs/performance.md`](docs/performance.md)):**
  - *Lo bueno:* en `75 × 60` celdas de `200` m (`20` semillas), el ruido mediano por número finito de partículas baja de **`14 %`** (`2000` partículas/h) a **`8 %`** (`5000`) y **`4 %`** (`20000`), y sus barras del `80 %` y `95 %` cubren **`79`–`80 %`** y **`93`–`94 %`** ([`docs/sampling.md`](docs/sampling.md)). La memoria máxima va de **`7` MB** (`75 × 60` celdas, `15 × 12` km) a **`207` MB** (`600 × 480` celdas, `120 × 96` km) con `20000` partículas/h, y **`108` MB** con `1.000.000` de partículas/h en `150 × 120` celdas ([`docs/performance.md`](docs/performance.md)).
  - *Lo malo:* esa barra de muestreo **no mide** errores de viento, emisiones ni física ([`docs/sampling.md`](docs/sampling.md)); y los tiempos de [`docs/performance.md`](docs/performance.md) (**`0,92` a `7,36` s** en `5` hilos) se tomaron con la máquina saturada (carga **`37,99`** en `16` CPUs lógicas), por lo que están inflados y deben repetirse en reposo.

## Qué NO hace

- **No da consejos por barrio** ni dice cómo está el aire en «tu casa».
- **No muestra un pronóstico en vivo de hoy** ni publica series de mediciones de SINCA (la noche incluida en la página es inventada sobre relieve y barrios reales; SINCA reserva todos los derechos).
- **No reemplaza a la autoridad sanitaria ni ambiental** (MMA, MINSAL, SEC) ni agrega consejos médicos propios: `humo.html` y `hoja.html` solo copian frases textuales oficiales con su enlace y fecha.
- **No modela tráfico, industrias, quemas agrícolas, incendios en vivo, restricciones en episodios críticos ni fondo regional.**
- **No envía alertas programadas** (requerirían un servidor de notificaciones) **ni recolecta datos personales**, cuentas, cookies o ubicación GPS.

## Cómo ayudar

- Lee [`CONTRIBUTING.md`](CONTRIBUTING.md) para armar y probar todo con `./ci.sh` y conocer las reglas sobre pruebas, datos y textos de seguridad.
- Elige una de las cinco tareas iniciales en [`docs/first-tasks.md`](docs/first-tasks.md).
- Si ves un texto o diseño que pueda confundir o poner en riesgo a alguien, repórtalo con la plantilla **Wrong or dangerous advice** o en privado según [`SECURITY.md`](SECURITY.md).
- La participación se rige por [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md) (sin correos; canal privado vía *Security → Report a vulnerability* en GitHub). Para citar el software, revisa [`CITATION.cff`](CITATION.cff).

## Licencias

El código es [MIT](LICENSE). **Los datos no son automáticamente MIT** (detalle archivo por archivo en [`DATA.md`](DATA.md)): los nombres y posiciones de barrios vienen de OpenStreetMap bajo licencia [ODbL 1.0](https://www.openstreetmap.org/copyright) (no MIT), y el relieve proviene de Copernicus DEM bajo su licencia y avisos obligatorios. Dependencias y licencias de terceros: [`THIRD_PARTY.md`](THIRD_PARTY.md).
