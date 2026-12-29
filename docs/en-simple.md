# bruma, explicado en simple

> **En temas de salud, episodios críticos (alerta, preemergencia o emergencia) y pronóstico oficial del día, manda siempre el Ministerio del Medio Ambiente:** <https://airechile.mma.gob.cl/>. `bruma` no reemplaza los avisos oficiales.

## En diez segundos

En ciudades del sur de Chile como Temuco y Padre Las Casas, en las tardes y noches frías de invierno el aire helado baja hacia el fondo del valle y atrapa el humo de miles de estufas a leña.

- Si abres las ventanas a mala hora, llenas la casa de humo fino.
- Si no ventilas nunca, adentro se juntan humedad y aire encerrado.

`bruma` es una herramienta libre y gratuita que estamos construyendo para mostrar **cómo se mueve el humo hora por hora** y ayudarte a ver **en qué ventana de la tarde conviene abrir («Ventila») y a qué hora volver a cerrar («Cierra»)**.

## Qué hace hoy de verdad (y qué todavía no)

La regla principal de este proyecto es **nunca dar falsa seguridad**. Si algo todavía no está comprobado o falta un dato, la página lo dice de frente:

1. **Muestra un episodio que ya pasó, no el pronóstico de hoy.**
   En su estado actual, la página revive un día real de invierno usando lo que midieron las estaciones, hora por hora. Arriba avisa con claridad que eso ya ocurrió y deja un enlace directo al aviso oficial de hoy.
2. **Las horas de «Ventila» y «Cierra» salen solo de mediciones reales.**
   Ningún cálculo sin comprobar entra en ese resumen para la ciudad:
   - **Ventila:** busca las dos horas seguidas con menos humo medido entre las 12:00 y las 19:59.
   - **Cierra:** marca la primera hora más tarde en que el humo llega al doble de ese nivel de la tarde y supera al menos los $50\ \mu\text{g/m}^3$.
   - Si ese día el aire estuvo tan cargado que ni en la mejor hora bajó de $50\ \mu\text{g/m}^3$, la página te avisa sin rodeos: es solo la ventana *menos mala*, para ventilar corto.
3. **Todavía no damos consejos específicos por barrio.**
   Puedes tocar tu barrio en el mapa (o escribir su nombre) para ver cuál es la estación oficial más cercana, a cuántos kilómetros queda y cuánto midió a esa hora. Pero la página **todavía no da recomendaciones distintas por barrio**.
   ¿Por qué? Porque aunque ya programamos el motor físico que calcula el viento del valle y el movimiento del humo, **todavía falta demostrar con inviernos completos que acierta mejor que métodos más simples**. Mientras no les gane con pruebas limpias y podamos mostrarte su margen de error real, preferimos decir *«todavía no»* antes que inventar certezas.
4. **Por qué en algunas copias no vienen los datos del episodio.**
   La red oficial SINCA todavía no publica una licencia abierta que permita volver a distribuir sus archivos de mediciones. Mientras no exista autorización expresa, no subimos esos datos crudos y la pantalla explica el motivo.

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
