<!-- UNTESTED DRAFT -->
# Money and tax rules assumed by this experiment

These rules are what the experiment assumes. The platform specification written later may revise them; a revision must change the vectors with a recorded reason (in `corrections.md`). Nothing here tests the law of any country: tax is a manual rate table the admin edits, and the vectors only test arithmetic and rounding.

## The rule set

- Amounts are integers in minor units (BigInt in JavaScript, strings in files and on the wire). Currency exponents: JPY and KRW 0; USD, EUR, GBP, CHF 2; KWD, BHD, OMR 3.
- Rates are integer basis points (825 means 8.25%). Rounding of a non-negative fraction n over d to an integer: `half_up` rounds an exact half up; `half_even` rounds an exact half to the even integer. Each cart names its rounding mode (default `half_up`).
- Line subtotal is unit price times quantity. A percentage discount on a line is the rounded product of the line subtotal and the basis points over 10,000, never more than the subtotal. A fixed order discount D over the targeted lines (by default all item lines, not shipping) is allocated by largest remainder in proportion to line subtotals: each line first gets the floor of D times its subtotal over the targeted total S; the leftover units go one each to the lines with the largest exact remainders (compare remainders as integers); ties go to the lower line index; D is capped at S. Shipping is a line of kind `shipping` with its own rate; a free-shipping promotion sets that line's discount to its subtotal.
- Taxable amount of a line is subtotal minus its discount. Tax-exclusive: tax is the rounded product of the taxable amount and the rate over 10,000; the line total is taxable plus tax. Tax-inclusive: prices are gross; tax is the rounded value of taxable times the rate over (10,000 plus the rate); the line total equals the taxable gross. When a tax-inclusive price is shown for an origin rate and the destination rate differs, the store setting `keep_gross` computes tax at the destination rate from the gross, and `keep_net` takes the net at the origin rate, then adds tax at the destination rate on that net.
- Rounding happens per line only; order tax is the sum of line taxes; the grand total is the sum of line totals.
- Refunds go by quantity per line with a cumulative rule: after cumulative refunded quantity R of Q, the cumulative refunded total is the rounded value of line total times R over Q, and the cumulative refunded tax is the rounded value of line tax times R over Q; each refund event pays the difference to the previous cumulative values, so the events sum exactly to the line total and tax. The refunded net is total minus tax.

## Clarifications (the rule set is silent; these fix the reading, they do not change a rule)

1. A cart is tax-inclusive exactly when `inclusive_policy` is not null; `null` means tax-exclusive. A plain inclusive cart (no origin rate) uses `keep_gross`.
2. `keep_gross`: tax = round(taxable x destination rate / (10,000 + destination rate)); total = taxable; the origin rate is ignored.
3. `keep_net`: origin tax = round(taxable x origin rate / (10,000 + origin rate)); net = taxable - origin tax; tax = round(net x destination rate / 10,000); line total = net + tax. The line's `taxable` stays subtotal minus discount (the gross at the origin rate). A null origin rate means the destination rate.
4. `rate_bp` is the destination rate (the rate used for tax); `origin_rate_bp` is only read by `keep_net`.
5. A line gets one kind of discount in these vectors (percentage, free shipping, or a share of the fixed order discount). If an implementation meets more than one, the amounts add and the sum is capped at the subtotal.
6. `free_shipping` is only valid on a line of kind `shipping`.
7. The fixed order discount targets item lines only. If the targeted subtotal S is zero, every share is zero.
8. A refund event is a map from line id to the quantity refunded in that event; the cumulative quantity may never exceed the line quantity.
9. Percentage discount, tax and refund rounding all use the cart's rounding mode; the largest-remainder allocation uses no rounding.

## Worked examples of the rounding rule

- half_up: 164.9175 becomes 165; 10.5 becomes 11; 0.5 becomes 1.
- half_even: 10.5 becomes 10 (10 is even); 9.5 becomes 10 (10 is even); 2.5 becomes 2; 3.5 becomes 4; 164.9175 still becomes 165 (not a half).
- Allocation: D = 100 over three lines of 1,000 (S = 3,000): floors 33, 33, 33; each exact remainder is 1,000; one leftover unit goes to the lowest index, so the shares are 34, 33, 33.
- Cumulative refund: line total 3,248 over quantity 3. After one unit the cumulative value is round(3,248 x 1 / 3) = 1,083; after two it is round(6,496 / 3) = 2,165, so the second event pays 1,082; after three it is 3,248, so the third event pays 1,083. The events sum to 3,248.