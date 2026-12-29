# Reporte de implementación: ficha 1

```text
Ficha                 01 — Corregir la captura de decimales y traer las fechas a medio escribir
Estado                COMPLETADA
Archivos              client/src/utils/decimalInput.js
                      client/src/utils/dateValue.js
                      client/src/hooks/useDateDraft.js (nuevo)
                      client/src/ui-component/forms/DecimalField.jsx
                      client/src/ui-component/forms/DateField.jsx
                      client/src/ui-component/forms/DateRangeField.jsx
                      client/src/ui-component/forms/DateTimeField.jsx
                      client/test/utils/decimalInput.test.js
                      client/test/utils/dateValue.test.js
                      client/test/ui-component/forms/MoneyField.test.jsx
Tests unitarios       decimalInput: punto decimal con scale 2, 3, 1 y 0, miles con varios puntos.
                      dateValue: fecha inexistente y año a medio escribir.
                      MoneyField.test: 12.5 en MeasureField scale 3 queda "12.500"; 1500.50 en
                      MoneyField queda "1500.50".
                      Con el código anterior fallaban 7 de 18 (12.5 daba "125.000" y 1500.50 daba
                      "150050.00").
Verificación          cliente, en paralelo: npm run lint (ok) · npm test (61 archivos, 218 tests, en
                      verde) · npm run build (ok). Servidor no corrido: la ficha no lo toca.
Desvíos               Ninguno. Los archivos se copiaron de PLANTILLA enteros; sobre decimalInput.js
                      se agregó la regla del punto único (entero 0 o scale >= 3) y su comentario.
Componentes           Reutilizados: DecimalField, MeasureField, MoneyField. Nuevo: hooks/useDateDraft
                      (viene de PLANTILLA, ya registrado en REUSE_CATALOG).
Diseño                No hay pantalla ni disposición nueva: solo cambia el comportamiento de los
                      campos. No revisado en navegador (375 px, 1280 px, modo oscuro).
```

## Cambios de comportamiento que trae la copia

- Al editar un importe o una medida se quitan los ceros finales (`1234.50` se edita como `1234,5`; al salir del campo un importe se sigue viendo `1.234,50`).
- Un campo decimal con valor 0 queda seleccionado al entrar.
- `DecimalField` admite `onUserChange`; `DateField` admite `size` y `clearable`.

## Para el verificador funcional

- Producto con precio `1500.50`: se lee `1500.50`.
- Consulta con peso `12.5` y temperatura `38.5`: se leen 12,5 y 38,5.
- Escribir una fecha a mano, dígito por dígito: no se borra mientras se escribe.
- Los datos ya guardados con el error anterior no se corrigen con este cambio.
