# Owner spot-check sheet

Ten vectors chosen with the fixed seed 20261201. Amounts are whole minor units: with exponent 2, 1999 means 19.99; with exponent 0, 1999 means 1999; with exponent 3, 1999 means 1.999.

Work each vector with a calculator from its inputs and the rules in `RULES.md`, without looking at the worked steps first. Then compare with the expected values. Record the outcome in `spot-check-result.md`.

## v06: two items and a taxed shipping line at three different rates

Currency USD (exponent 2), rounding half_up, inclusive policy none (tax-exclusive), fixed order discount none.

### Inputs

| line | kind | unit price | qty | rate bp | origin rate bp | percentage discount bp | free shipping |
| --- | --- | --- | --- | --- | --- | --- | --- |
| L1 | item | 1250 | 2 | 2000 | - | - | no |
| L2 | item | 899 | 1 | 700 | - | - | no |
| S1 | shipping | 599 | 1 | 1000 | - | - | no |

### Expected values

| line | subtotal | discount | taxable | tax | total |
| --- | --- | --- | --- | --- | --- |
| L1 | 2500 | 0 | 2500 | 500 | 3000 |
| L2 | 899 | 0 | 899 | 63 | 962 |
| S1 | 599 | 0 | 599 | 60 | 659 |

| order subtotal | order discount | order tax | grand total |
| --- | --- | --- | --- |
| 3998 | 0 | 623 | 4621 |

### Worked steps

1. L1 subtotal = 1250 x 2 = 2500; tax = 2500 x 2000 / 10000 = 500; total = 3000
2. L2 subtotal = 899; tax = 899 x 700 / 10000 = 629300 / 10000 = 62.93, rounds to 63; total = 962
3. S1 subtotal = 599; tax = 599 x 1000 / 10000 = 59.9, rounds to 60; total = 659
4. order: subtotal 2500 + 899 + 599 = 3998; tax 500 + 63 + 60 = 623; grand total 3000 + 962 + 659 = 4621 (3998 + 623 = 4621)

## v11: EUR inclusive prices with free shipping

Currency EUR (exponent 2), rounding half_up, inclusive policy keep_gross, fixed order discount none.

### Inputs

| line | kind | unit price | qty | rate bp | origin rate bp | percentage discount bp | free shipping |
| --- | --- | --- | --- | --- | --- | --- | --- |
| L1 | item | 2400 | 1 | 2000 | - | - | no |
| S1 | shipping | 590 | 1 | 2000 | - | - | yes |

### Expected values

| line | subtotal | discount | taxable | tax | total |
| --- | --- | --- | --- | --- | --- |
| L1 | 2400 | 0 | 2400 | 400 | 2400 |
| S1 | 590 | 590 | 0 | 0 | 0 |

| order subtotal | order discount | order tax | grand total |
| --- | --- | --- | --- |
| 2990 | 590 | 400 | 2400 |

### Worked steps

1. L1 inclusive: tax = 2400 x 2000 / (10000 + 2000) = 4800000 / 12000 = 400; total = taxable = 2400
2. S1 free shipping: discount = 590; taxable 0; tax 0; total 0
3. order: subtotal 2990, discount 590, tax 400, grand total 2400

## v13: three inclusive lines of 1000 at 20 percent: each tax rounds up, whole cart is exact

Currency EUR (exponent 2), rounding half_up, inclusive policy keep_gross, fixed order discount none.

### Inputs

| line | kind | unit price | qty | rate bp | origin rate bp | percentage discount bp | free shipping |
| --- | --- | --- | --- | --- | --- | --- | --- |
| L1 | item | 1000 | 1 | 2000 | - | - | no |
| L2 | item | 1000 | 1 | 2000 | - | - | no |
| L3 | item | 1000 | 1 | 2000 | - | - | no |

### Expected values

| line | subtotal | discount | taxable | tax | total |
| --- | --- | --- | --- | --- | --- |
| L1 | 1000 | 0 | 1000 | 167 | 1000 |
| L2 | 1000 | 0 | 1000 | 167 | 1000 |
| L3 | 1000 | 0 | 1000 | 167 | 1000 |

| order subtotal | order discount | order tax | grand total |
| --- | --- | --- | --- |
| 3000 | 0 | 501 | 3000 |

### Worked steps

1. each line tax = 1000 x 2000 / 12000 = 166.67, rounds to 167; total = 1000
2. order tax = 167 x 3 = 501 (the whole cart 3000 x 2000 / 12000 = 500 exactly, so per-line rounding differs)
3. order: subtotal 3000, discount 0, tax 501, grand total 3000

## v14: five inclusive lines whose tax is an exact half, banker's rounding

Currency USD (exponent 2), rounding half_even, inclusive policy keep_gross, fixed order discount none.

### Inputs

| line | kind | unit price | qty | rate bp | origin rate bp | percentage discount bp | free shipping |
| --- | --- | --- | --- | --- | --- | --- | --- |
| L1 | item | 3 | 1 | 2000 | - | - | no |
| L2 | item | 15 | 1 | 2000 | - | - | no |
| L3 | item | 9 | 1 | 2000 | - | - | no |
| L4 | item | 21 | 1 | 2000 | - | - | no |
| L5 | item | 27 | 1 | 2000 | - | - | no |

### Expected values

| line | subtotal | discount | taxable | tax | total |
| --- | --- | --- | --- | --- | --- |
| L1 | 3 | 0 | 3 | 0 | 3 |
| L2 | 15 | 0 | 15 | 2 | 15 |
| L3 | 9 | 0 | 9 | 2 | 9 |
| L4 | 21 | 0 | 21 | 4 | 21 |
| L5 | 27 | 0 | 27 | 4 | 27 |

| order subtotal | order discount | order tax | grand total |
| --- | --- | --- | --- |
| 75 | 0 | 12 | 75 |

### Worked steps

1. inclusive tax at 2000 = price x 2000 / 12000 = price / 6
2. L1: 3 / 6 = 0.5, exact half, 0 is even, tax 0
3. L2: 15 / 6 = 2.5, exact half, 2 is even, tax 2
4. L3: 9 / 6 = 1.5, exact half, 2 is even, tax 2
5. L4: 21 / 6 = 3.5, exact half, 4 is even, tax 4
6. L5: 27 / 6 = 4.5, exact half, 4 is even, tax 4
7. order: subtotal 3 + 15 + 9 + 21 + 27 = 75; tax 0 + 2 + 2 + 4 + 4 = 12; grand total 75 (inclusive totals equal the gross)

## v34: a percentage above 100 percent is capped at the subtotal; a 50 percent discount with an exact half

Currency USD (exponent 2), rounding half_up, inclusive policy none (tax-exclusive), fixed order discount none.

### Inputs

| line | kind | unit price | qty | rate bp | origin rate bp | percentage discount bp | free shipping |
| --- | --- | --- | --- | --- | --- | --- | --- |
| L1 | item | 1200 | 1 | 1000 | - | 12000 | no |
| L2 | item | 999 | 1 | 1000 | - | 5000 | no |

### Expected values

| line | subtotal | discount | taxable | tax | total |
| --- | --- | --- | --- | --- | --- |
| L1 | 1200 | 1200 | 0 | 0 | 0 |
| L2 | 999 | 500 | 499 | 50 | 549 |

| order subtotal | order discount | order tax | grand total |
| --- | --- | --- | --- |
| 2199 | 1700 | 50 | 549 |

### Worked steps

1. L1 discount = 1200 x 12000 / 10000 = 1440, capped at the subtotal 1200; taxable 0; tax 0; total 0
2. L2 discount = 999 x 5000 / 10000 = 499.5, exact half rounds up to 500; taxable = 499
3. L2 tax = 499 x 1000 / 10000 = 49.9, rounds to 50; total = 499 + 50 = 549
4. order: subtotal 2199, discount 1200 + 500 = 1700, tax 50, grand total 549

## v40: keep_net, price set for 19 percent, destination rate 21 percent: the net is kept, the customer pays more

Currency EUR (exponent 2), rounding half_up, inclusive policy keep_net, fixed order discount none.

### Inputs

| line | kind | unit price | qty | rate bp | origin rate bp | percentage discount bp | free shipping |
| --- | --- | --- | --- | --- | --- | --- | --- |
| L1 | item | 11900 | 1 | 2100 | 1900 | - | no |

### Expected values

| line | subtotal | discount | taxable | tax | total |
| --- | --- | --- | --- | --- | --- |
| L1 | 11900 | 0 | 11900 | 2100 | 12100 |

| order subtotal | order discount | order tax | grand total |
| --- | --- | --- | --- |
| 11900 | 0 | 2100 | 12100 |

### Worked steps

1. taxable = 11900 (gross at the origin rate)
2. origin tax = 11900 x 1900 / 11900 = 1900 exactly; net = 11900 - 1900 = 10000
3. tax at the destination rate on the net = 10000 x 2100 / 10000 = 2100
4. L1 total = net + tax = 10000 + 2100 = 12100
5. order: subtotal 11900, discount 0, tax 2100, grand total 12100

## v41: keep_net, price set for 19 percent, destination rate 7 percent: the customer pays less

Currency EUR (exponent 2), rounding half_up, inclusive policy keep_net, fixed order discount none.

### Inputs

| line | kind | unit price | qty | rate bp | origin rate bp | percentage discount bp | free shipping |
| --- | --- | --- | --- | --- | --- | --- | --- |
| L1 | item | 11900 | 1 | 700 | 1900 | - | no |

### Expected values

| line | subtotal | discount | taxable | tax | total |
| --- | --- | --- | --- | --- | --- |
| L1 | 11900 | 0 | 11900 | 700 | 10700 |

| order subtotal | order discount | order tax | grand total |
| --- | --- | --- | --- |
| 11900 | 0 | 700 | 10700 |

### Worked steps

1. origin tax = 1900 (as in the previous vector); net = 10000
2. tax at the destination rate on the net = 10000 x 700 / 10000 = 700
3. L1 total = 10000 + 700 = 10700
4. order: subtotal 11900, discount 0, tax 700, grand total 10700

## v43: JPY keep_net on a quantity of three

Currency JPY (exponent 0), rounding half_up, inclusive policy keep_net, fixed order discount none.

### Inputs

| line | kind | unit price | qty | rate bp | origin rate bp | percentage discount bp | free shipping |
| --- | --- | --- | --- | --- | --- | --- | --- |
| L1 | item | 1980 | 3 | 800 | 1000 | - | no |

### Expected values

| line | subtotal | discount | taxable | tax | total |
| --- | --- | --- | --- | --- | --- |
| L1 | 5940 | 0 | 5940 | 432 | 5832 |

| order subtotal | order discount | order tax | grand total |
| --- | --- | --- | --- |
| 5940 | 0 | 432 | 5832 |

### Worked steps

1. L1 subtotal = 1980 x 3 = 5940; taxable = 5940
2. origin tax = 5940 x 1000 / 11000 = 540 exactly; net = 5940 - 540 = 5400
3. tax at the destination rate on the net = 5400 x 800 / 10000 = 432
4. L1 total = 5400 + 432 = 5832
5. order: subtotal 5940, discount 0, tax 432, grand total 5832

## v49: refund of half a line whose total is odd, banker's rounding

Currency USD (exponent 2), rounding half_even, inclusive policy none (tax-exclusive), fixed order discount none.

### Inputs

| line | kind | unit price | qty | rate bp | origin rate bp | percentage discount bp | free shipping |
| --- | --- | --- | --- | --- | --- | --- | --- |
| L1 | item | 1000 | 2 | 825 | - | - | no |

Refund events (line x quantity):

- event 1: L1 x 1
- event 2: L1 x 1

### Expected values

| line | subtotal | discount | taxable | tax | total |
| --- | --- | --- | --- | --- | --- |
| L1 | 2000 | 0 | 2000 | 165 | 2165 |

| order subtotal | order discount | order tax | grand total |
| --- | --- | --- | --- |
| 2000 | 0 | 165 | 2165 |

| refund | line | total refunded | tax refunded |
| --- | --- | --- | --- |
| event 1 | L1 | 1082 | 82 |
| event 1 | event sum | 1082 | 82 |
| event 2 | L1 | 1083 | 83 |
| event 2 | event sum | 1083 | 83 |

### Worked steps

1. L1 subtotal = 1000 x 2 = 2000; tax = 2000 x 825 / 10000 = 165 exactly; total = 2165
2. event 1: R = 1 of 2: total 2165 / 2 = 1082.5 exact half, even neighbour 1082; tax 165 / 2 = 82.5 exact half, even neighbour 82; pays 1082 and 82
3. event 2: R = 2: total 2165, tax 165; pays 2165 - 1082 = 1083 and 165 - 82 = 83
4. sums: 1082 + 1083 = 2165; 82 + 83 = 165
5. order: subtotal 2000, discount 0, tax 165, grand total 2165

## v50: the same refund with half_up rounding: the larger part is paid first

Currency USD (exponent 2), rounding half_up, inclusive policy none (tax-exclusive), fixed order discount none.

### Inputs

| line | kind | unit price | qty | rate bp | origin rate bp | percentage discount bp | free shipping |
| --- | --- | --- | --- | --- | --- | --- | --- |
| L1 | item | 1000 | 2 | 825 | - | - | no |

Refund events (line x quantity):

- event 1: L1 x 1
- event 2: L1 x 1

### Expected values

| line | subtotal | discount | taxable | tax | total |
| --- | --- | --- | --- | --- | --- |
| L1 | 2000 | 0 | 2000 | 165 | 2165 |

| order subtotal | order discount | order tax | grand total |
| --- | --- | --- | --- |
| 2000 | 0 | 165 | 2165 |

| refund | line | total refunded | tax refunded |
| --- | --- | --- | --- |
| event 1 | L1 | 1083 | 83 |
| event 1 | event sum | 1083 | 83 |
| event 2 | L1 | 1082 | 82 |
| event 2 | event sum | 1082 | 82 |

### Worked steps

1. L1 subtotal 2000; tax 165; total 2165 (as in the previous vector)
2. event 1: R = 1 of 2: total 2165 / 2 = 1082.5 exact half rounds up to 1083; tax 82.5 rounds up to 83; pays 1083 and 83
3. event 2: R = 2: total 2165, tax 165; pays 2165 - 1083 = 1082 and 165 - 83 = 82
4. sums: 1083 + 1082 = 2165; 83 + 82 = 165
5. order: subtotal 2000, discount 0, tax 165, grand total 2165

