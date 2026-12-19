# DEC-024 — Aritmética decimal exacta y una sola regla de redondeo, por línea antes de sumar

**Tipo:** Obligatoria · Base

## Contexto

El redondeo estaba repetido en varios archivos, algunos porcentajes pasaban por `Number`, y en el cliente había formateadores con `parseFloat`. Nada impedía volver a introducir punto flotante.

## Decisión

- **Columnas:**

  | Qué | Escala | Columna | Funciones |
  | --- | --- | --- | --- |
  | Importe | 2 | `DECIMAL(18,2)` | `roundMoney`, `toMoney`, `moneyText` |
  | Porcentaje pactado | 2 | `DECIMAL(5,2)` | `toPercent`, `percentText` |
  | Razón derivada (evidencia) | 6 | `DECIMAL(9,6)` | `roundRatio`, `ratioText` |

  Nunca `FLOAT` ni `DOUBLE`.
- **Una sola librería: `Prisma.Decimal`** (es decimal.js). Sin dependencia nueva.
- **Una sola regla de redondeo: medio hacia arriba** (`ROUND_HALF_UP`), solo cuando sobran decimales, en `common/utils/money.utils.js`, el único archivo del servidor que redondea.
- **Por línea, antes de sumar:** cada parte porcentual se calcula con `percentOf(base, %)`, que redondea esa línea; `sumMoney` suma líneas ya redondeadas sin volver a redondear. El total coincide siempre con la suma de lo mostrado.
- **Un importe se recibe como cadena** y así se trata hasta entrar en `Prisma.Decimal`. El servidor no usa `parseFloat`, `.toNumber()`, ni `Number` o `Math` sobre importes, porcentajes o saldos.
- **Lo vigila un test guardián** (`floatingPoint.guard.test.js`), que falla con el archivo y la línea, también si aparece redondeo fuera de `money.utils.js`. Excepciones en su lista `ALLOWED`, con motivo (un indicador de días no es dinero).
- **El cliente no calcula importes y formatea sobre el texto** (`fMoneyText`, `fPercentText`; redondeo de presentación con `BigInt` sobre los dígitos).

## Descartado

- **Librería nueva** (`big.js`, `dinero.js`): `Prisma.Decimal` ya es exacta.
- **Redondear solo el total:** no coincidiría con la suma de las líneas.
- **Redondeo bancario:** sin motivo contable para preferirlo; si el negocio lo pide, se cambia en un solo lugar.

## Qué implica

- Todo cálculo de dinero usa `money.utils.js`. Una parte porcentual, con `percentOf`, nunca con `times(…).dividedBy(100)` suelto.
- La batería de casos límite vive en `money.utils.test.js` y la valida alguien de contabilidad cuando el dominio lo requiere.
