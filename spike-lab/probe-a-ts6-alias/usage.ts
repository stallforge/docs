// UNTESTED DRAFT
import type { components, paths } from './generated/schema.js';

type Payment = components['schemas']['Payment'];
type CreateBody = paths['/payments']['post']['requestBody']['content']['application/json'];

export const method: components['schemas']['PaymentMethod'] = { kind: 'card', last4: '4242' };
export const body: CreateBody = { amount: '500', currency: 'EUR', method };
export const payment: Payment = { id: 'p1', amount: '500', currency: 'EUR', note: null, status: 'created' };
export const note: Payment['note'] = 'text';