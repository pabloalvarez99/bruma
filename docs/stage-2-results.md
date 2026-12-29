# Stage 2: results

`datos`, 2026-12-29. The blanks of `stage-2-text.md`, written before there were
figures and left as it was (sha256
`c7d714bb99a19c9cc872be5d2291c43717d41351e6195ea7f609f49a1f349afd`). Its rule picks
**Tie**: at level 80, pooled, all six verdicts are a tie. The output adds neither
of the two optional sentences. `advice_allowed` stays false.

Source: the output of `bruma-eval CACHE --warnings` over 2021 to 2024, kept out of
git because it holds counts of rivals (sha256
`41d055a79e91beb4bccd806cf53e3b979fee9b1e7ee8d61f457aaf83c85ae726`).

## In plain sight

- **Level 80: 194 station-nights were bad. The model warned of 40 and missed 154.**
- The verdict is a tie against all six simple methods, at 50, 80, 110 and
  170 µg/m³: bruma neither wins nor loses against any.
- **A departure:** the check that the data were complete was made after part of
  the result had been seen, not before. It passed and nothing was run again.
- **2021 scored no night:** the European forecast (CAMS global) in the form used
  is served from August 2022, so that winter has neither the floor our figure
  needs nor the two European rivals.

## Español

> **En el nivel 80 hubo 194 noches-estación malas. bruma avisó 40; se le pasaron
> 154.**
>
> Probamos en inviernos que no habíamos mirado (2022, solo en parte, 2023 y 2024)
> si bruma habría avisado las noches malas: aquellas en que el promedio de MP2,5
> de una estación entre las 18:00 y las 10:59 llegó a 80 µg/m³. Fueron 1212
> noches-estación en 415 noches; 194 noches-estación fueron malas. Quedaron fuera
> 957 por falta de datos.
>
> bruma avisó 40 de esas 194, se le escaparon 154, y de sus 54 avisos, 14 fueron
> en noches que no resultaron malas.
>
> Contra cada método simple: ayer, empate; el promedio de cada hora, empate; el
> pronóstico europeo corregido, empate; el europeo corregido por hora, empate; la
> última medición, empate; nuestro modelo solo, empate.
>
> **En los inviernos probados no se pudo demostrar que bruma avise las noches
> malas mejor que los métodos simples. Eso tampoco demuestra que avisen igual:
> con estas noches se distingue una diferencia de unos 20 puntos en noches
> escapadas, no una de 10 contra «ayer» o «la última medición». bruma no da
> consejo para esta noche.**
>
> Un desvío: la comprobación de que los datos estaban completos se hizo después de
> ver parte del resultado, no antes. Salió bien y nada se volvió a correr.
>
> 2021 no puntuó ninguna noche: el servicio del que bajamos el pronóstico europeo
> lo entrega solo desde agosto de 2022, y sin él no se puede calcular nuestra cifra
> ni compararla.
>
> En los niveles 50, 110 y 170 el resultado también es empate contra los seis.
>
> Ojo: nuestra cifra no es la oficial (que es un promedio de 24 horas) y un aviso
> nuestro no es una alerta. La prueba usa una altura de mezcla reconstruida
> después (ERA5), que al mediodía de ese día todavía no existía; en la práctica
> habría que usar la pronosticada. No comparamos contra el aviso oficial. Manda
> el aviso oficial.

## English

> **At level 80, 194 station-nights were bad. bruma warned of 40; it missed 154.**
>
> We tested, on winters we had not looked at (2022, in part only, 2023 and 2024),
> whether bruma would have warned of the bad nights: those where a station's mean
> PM2.5 from 18:00 to 10:59 reached 80 µg/m³. 1212 station-nights over 415 nights;
> 194 were bad; 957 were left out for lack of data. bruma warned of 40 of those
> 194, missed 154, and 14 of its 54 warnings were on nights that did not turn out
> bad. Against each simple method: yesterday, tie; hourly mean, tie; corrected
> European forecast, tie; corrected by hour, tie; last reading, tie; our model
> alone, tie.
>
> **Tie:** it could not be shown that bruma warns of bad nights better than the
> simple methods. That does not show they warn equally well: these nights can
> tell apart about 20 points of missed nights, not 10 against "yesterday" or "the
> last reading". bruma gives no advice for tonight.
>
> A departure: the check that the data were complete was made after part of the
> result had been seen, not before. It passed and nothing was run again.
>
> 2021 scored no night: the service we take the European forecast from only has it
> from August 2022, and without it our figure can neither be computed nor
> compared.
>
> At levels 50, 110 and 170 the result is also a tie against all six.
>
> Our figure is not the official one (a 24-hour mean) and a warning of ours is not
> an alert. The test uses a mixing height reconstructed afterwards (ERA5), which
> did not exist at noon that day; in practice the forecast one would be needed. We
> do not compare against the official notice. The official notice comes first.
