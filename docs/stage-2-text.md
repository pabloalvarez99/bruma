# Stage 2: the text, written before there are figures

`datos`, 2026-12-29. Written when the cache held no ERA5 run of 2021 to 2024 and
no output of `bruma-eval --warnings`. Only the blanks are filled later; which of
the three conclusions is printed follows the rule below. A change to the wording
after the figures are out is a separate commit that says why.

## Which conclusion applies

Level 80, winters pooled, verdicts as `warnings-protocol.md` leaves them (with
the rule that the winters must agree). The four rivals that decide advice:
yesterday, hourly mean, CAMS x factor, CAMS x hour factor.

- **Win:** a win in missed nights, in every winter, against all four.
- **Loss:** a loss against at least one of the four.
- **Tie:** anything else, including wins against only some, or only by fewer false
  alarms.
- If fewer than 10 nights are bad, there are counts and no conclusion.

This mapping adds nothing to the rule; it says which paragraph goes out. All six
verdicts are printed in every case.

Decided by the orchestrator on 2026-12-29, before any figure: ERA5 does not
change the rule, and even with a **Win** the page gives no warning until it has
been tried with the forecast mixing height. So `advice_allowed` stays false
whatever this run says.

## What every version carries (es)

> Probamos en inviernos que no habíamos mirado (____ [inviernos con noches
> evaluadas]) si bruma habría avisado las noches malas: aquellas en que el
> promedio de MP2,5 de una estación entre las 18:00 y las 10:59 llegó a 80 µg/m³.
> Fueron ____ [noches-estación evaluadas] noches-estación en ____ [noches]
> noches; ____ [noches-estación malas] fueron malas. Quedaron fuera ____
> [noches-estación descartadas] por falta de datos.
>
> bruma avisó ____ [aciertos] de esas ____ [malas], se le escaparon ____
> [perdidas], y de sus ____ [avisos] avisos, ____ [falsas alarmas] fueron en
> noches que no resultaron malas.
>
> Contra cada método simple: ayer, ____; el promedio de cada hora, ____; el
> pronóstico europeo corregido, ____; el europeo corregido por hora, ____; la
> última medición, ____; nuestro modelo solo, ____.
>
> **[Conclusión]**
>
> Ojo: nuestra cifra no es la oficial (que es un promedio de 24 horas) y un aviso
> nuestro no es una alerta. La prueba usa una altura de mezcla reconstruida
> después (ERA5), que al mediodía de ese día todavía no existía; en la práctica
> habría que usar la pronosticada. No comparamos contra el aviso oficial. Manda
> el aviso oficial.

## The three conclusions (es)

**Win**

> En los inviernos probados, a bruma se le escaparon menos noches malas que a los
> cuatro métodos simples que fijamos de antemano. Aun así se le escaparon ____
> [perdidas] de ____ [malas]: que bruma no avise no significa que la noche vaya a
> estar limpia. Esta página todavía no avisa: antes hay que repetir la prueba
> con la altura de mezcla pronosticada.

**Tie**

> En los inviernos probados no se pudo demostrar que bruma avise las noches malas
> mejor que los métodos simples. Eso tampoco demuestra que avisen igual: con
> estas noches se distingue una diferencia de unos 20 puntos en noches
> escapadas, no una de 10 contra «ayer» o «la última medición». bruma no da
> consejo para esta noche.

**Loss**

> En los inviernos probados, bruma avisó las noches malas peor que ____ [métodos
> que le ganan]. Para saber si esta noche viene mala, no uses bruma: mira el
> aviso oficial.

Added when the output says so: «Los inviernos no coinciden entre sí.» / «El
resultado depende de cuántas veces avisa cada método.»

## The same (en)

> We tested, on winters we had not looked at (____), whether bruma would have
> warned of the bad nights: those where a station's mean PM2.5 from 18:00 to
> 10:59 reached 80 µg/m³. ____ station-nights over ____ nights; ____ were bad;
> ____ were left out for lack of data. bruma warned of ____ of those ____,
> missed ____, and ____ of its ____ warnings were on nights that did not turn out
> bad. Against each simple method: yesterday, ____; hourly mean, ____; corrected
> European forecast, ____; corrected by hour, ____; last reading, ____; our model
> alone, ____.
>
> **Win:** bruma missed fewer bad nights than the four simple methods we fixed
> beforehand. It still missed ____ of ____: no warning from bruma does not mean
> the night will be clean. This page does not warn yet: the test has first to be
> repeated with the forecast mixing height.
>
> **Tie:** it could not be shown that bruma warns of bad nights better than the
> simple methods. That does not show they warn equally well: these nights can
> tell apart about 20 points of missed nights, not 10 against "yesterday" or "the
> last reading". bruma gives no advice for tonight.
>
> **Loss:** bruma warned of bad nights worse than ____. To know whether tonight
> will be bad, do not use bruma: see the official notice.
>
> Our figure is not the official one (a 24-hour mean) and a warning of ours is not
> an alert. The test uses a mixing height reconstructed afterwards (ERA5), which
> did not exist at noon that day; in practice the forecast one would be needed. We
> do not compare against the official notice. The official notice comes first.

## For whoever fills it

Figures of ours only; for rivals, the verdict word and nothing else. The
2025 report weeks are calibration and do not go in this text. Winters that scored
no night are named as such (2021 has no CAMS, so no floor). The power sentence
in **Tie** comes from `more-winters-protocol.md`, point 7, for 408 nights: if
the nights scored are fewer than 356, check it against that table before
publishing.
