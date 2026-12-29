# bruma, explicado en simple

> **En temas de salud, episodios críticos (alerta, preemergencia o emergencia) y pronóstico oficial del día, manda siempre el Ministerio del Medio Ambiente:** <https://airechile.mma.gob.cl/>. `bruma` no reemplaza los avisos oficiales.

## En diez segundos

En ciudades del sur de Chile como Temuco y Padre Las Casas, en las tardes y noches frías de invierno el aire helado baja hacia el fondo del valle y atrapa el humo de miles de estufas a leña.

- Si abres las ventanas a mala hora, llenas la casa de humo fino.
- Si no ventilas nunca, adentro se juntan humedad y aire encerrado.

`bruma` es una herramienta libre y gratuita que estamos construyendo para mostrar **cómo se mueve el humo hora por hora** y ayudarte a ver **en qué ventana de la tarde conviene abrir («Ventila») y a qué hora volver a cerrar («Cierra»)**.

## Qué hace hoy de verdad (y qué todavía no)

La regla principal de este proyecto es **nunca dar falsa seguridad**. Si algo todavía no está comprobado o falta un dato, la página lo dice de frente:

1. **Muestra una noche de ejemplo inventada: no es un día real ni un pronóstico.**
   La página publicada muestra una **noche de ejemplo**: el relieve y los nombres de los barrios son reales, pero las estufas, el clima y los tres puntos son inventados. La página **no dibuja humo en el mapa** (esa capa está apagada hasta validar el modelo): se ve el relieve en gris achurado y tres puntos de ejemplo con sus cifras, que calcula nuestro modelo con esos datos inventados, así que no son el aire de ningún día real. Cada cifra dice «ejemplo, no es el aire de hoy». Arriba va **primero el aviso oficial del Ministerio del Medio Ambiente**, con el enlace a la situación real de hoy.
2. **Las horas de «Ventila» y «Cierra» son solo una demostración.**
   Se calculan con los tres puntos de ejemplo, con la misma regla que se aplicaría a una noche real con mediciones reales (la página lo dice junto a las palabras grandes):
   - **Ventila:** busca las dos horas seguidas con menos humo entre las 12:00 y las 19:59.
   - **Cierra:** marca la primera hora más tarde en que el humo llega al doble de ese nivel de la tarde y supera al menos los $50\ \mu\text{g/m}^3$.
   - Si ni en la mejor hora bajó de $50\ \mu\text{g/m}^3$, la página te avisa sin rodeos: es solo la ventana *menos mala*, para ventilar corto.
   Solo una copia privada que tenga la noche medida del 3 de julio de 2025 las calcula con lecturas de estaciones; esa noche no se publica (ver punto 4).
3. **Todavía no damos consejos específicos por barrio.**
   Toca tu barrio en el mapa (o escribe su nombre). A más de 1 km de una estación, la página **no muestra ningún número** (en la noche de ejemplo la cifra aparece a menos de 1 km de un *punto de ejemplo*, y esos puntos no están donde están las estaciones reales; la distancia que informa es a la estación oficial real): dice «no se sabe», cuántos kilómetros queda la estación oficial más cercana y enlaza a SINCA, donde esa estación publica sus mediciones. No copia ninguna.
   ¿Por qué? Porque aunque ya programamos el motor físico del viento del valle y el humo, **todavía no demostramos con inviernos completos que acierte mejor que métodos más simples**. En nuestras pruebas, para un lugar sin estación, ganó la estación más cercana. Mientras el modelo no les gane con pruebas limpias y podamos mostrarte su margen de error real, preferimos decir *«todavía no»* antes que inventar certezas.
4. **Por qué en algunas copias no vienen los datos del episodio.**
   La red oficial SINCA todavía no publica una licencia abierta que permita volver a distribuir sus archivos de mediciones. Mientras no exista autorización expresa, no subimos esos datos crudos: la página pública muestra en su lugar la noche de ejemplo inventada, con esa etiqueta.

## Qué significan los números en pantalla

- **MP2,5 ($\text{PM}_{2.5}$):** partículas finísimas del humo de leña (mucho más delgadas que un pelo). Entran profundo al respirar y, en niveles medios, pueden estar en el aire aunque casi no veas neblina.
- **$\mu\text{g/m}^3$ (microgramos por metro cúbico):** cuánto pesan esas partículas dentro de un cubo de aire de un metro por lado. Mientras más bajo el número, más limpio el aire.
- **La línea en $50$:** la norma chilena para MP2,5 (D.S. 12/2011 del MMA) fija $50\ \mu\text{g/m}^3$ para el **promedio de 24 horas**. En el gráfico por hora aparece solo como referencia visual para distinguir una tarde despejada de una noche pesada (donde las estaciones en Temuco pueden marcar varias veces ese valor).
- **Un guion (`–`):** cuando una estación no registró dato a cierta hora, la página muestra un guion y dice *«No hay dato»*. Jamás rellena un hueco con un cero ni inventa una lectura.

## Pensado para teléfonos sencillos, mala señal y privacidad total

- **Funciona sin señal después de la primera visita:** una vez cargada la página, puedes volver a abrirla y revisar las horas aunque se corte internet.
- **Liviano:** funciona en teléfonos baratos, en modo claro u oscuro, con teclado, y respeta si tu teléfono tiene activado reducir animaciones.
- **Nada tuyo sale de tu teléfono:** no pide cuenta, correo, ubicación GPS, ni usa cookies o rastreadores. Si eliges tu barrio, el nombre queda guardado únicamente dentro de tu propio teléfono.

---

*For the plain-language explanation in English, see [bruma, in plain words](for-everyone.md).*
