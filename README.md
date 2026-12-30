# bruma — el humo de leña en Temuco

[English](README.en.md)

**Ante una emergencia, llama: 131 ambulancia, 132 Bomberos, 133 Carabineros.** Los issues de GitHub son para problemas de la página; nadie los lee al momento.

**En temas de salud mandan las fuentes oficiales:** [aviso de hoy](https://airechile.mma.gob.cl/) · [mediciones](https://sinca.mma.gob.cl/) · Salud Responde **600 360 7777**.

![La página de bruma en un teléfono: indicaciones oficiales, advertencia sobre el modelo y un mapa de ejemplo inventado](docs/screenshot.png)

## Para quién

Para quien vive con humo de leña en Temuco y Padre Las Casas y quiere saber **qué hacer esta noche**: la página pone primero el aviso oficial, las recomendaciones oficiales y a quién llamar. Además construimos un modelo que estima cómo se mueve el humo.

## Cómo se usa

1. Abre la página y sigue lo de **«Esta noche»**.
2. Entra a **«Qué hacer con humo»** si necesitas más, o imprime la hoja para tu junta de vecinos o escuela.
3. El mapa es un **ejemplo inventado**: muestra tres puntos inventados; en el resto, no se sabe. No sirve para saber cómo está el aire.

## Qué tan confiable es

**Hoy nuestro modelo no predice mejor que métodos simples. No lo uses para decidir.**

- **En el invierno 2025 empata** ([resultados](docs/bench-results-2025.md)): error típico de 56,7 µg/m³, contra 56,8 a 59,2 de los métodos simples.
- **Sin un ajuste calculado después, pierde:** 66,0 contra 57,4 a 62,7 ([resultados](docs/bench-results-2025.md)).
- **En los barrios pierde:** usar la estación más cercana es mejor que nuestro modelo.
  En un barrio sin estación (invierno 2025, probado en solo tres lugares), el error típico del modelo es 57,0 µg/m³, contra 41,4 al usar la estación más cercana; corregir esa estación con el modelo tampoco ayuda: 58,7 ([resultados](docs/where-it-helps-results-2025.md)).
- **Sumarle el aire de fondo tampoco alcanzó:** empata en la noche completa y en la mañana pierde contra repetir lo de ayer y contra el promedio por hora ([resultados](docs/background-results-2025.md)).
- Ningún método probado es bueno para avisar las horas malas ([resultados](docs/bench-results-2025.md)).
- **El invierno 2026 está reservado para probar el modelo una sola vez.** El sello no es total: solo nuestras herramientas se niegan a leerlo, y parte se miró antes de sellar ([detalle](docs/test-winter.md)).

## Qué NO hace

- No pronostica el aire de hoy ni muestra mediciones.
- No da consejos por barrio ni sabe cómo está el aire en tu casa.
- No envía alertas.
- No pide cuenta, ubicación ni datos personales.

## Cómo ayudar

Cuéntanos si algo se entiende mal o puede hacer daño ([abre un issue](https://github.com/pabloalvarez99/bruma/issues/new/choose) o mira [cómo avisar en privado](SECURITY.md)). Si programas: [primeras tareas](docs/first-tasks.md) y [guía para aportar](CONTRIBUTING.md).

## Cómo correrlo

Necesitas Rust (con `wasm32-unknown-unknown`) y Node 22.

```sh
cd web && npm ci && npm run dev
```

`./ci.sh` corre todas las pruebas.

## Licencia

Código: [MIT](LICENSE), Copyright (c) 2026 Pablo Figueroa Álvarez. Los datos tienen sus propias licencias ([DATA.md](DATA.md)): los nombres de barrios son de OpenStreetMap (ODbL) y el relieve, de Copernicus DEM. [Terceros](THIRD_PARTY.md). El [código de conducta](CODE_OF_CONDUCT.md) se adapta de Contributor Covenant 2.1, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
