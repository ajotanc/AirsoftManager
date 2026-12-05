// Financeiro: cobranças, comprovantes e confirmação de pagamentos.
import { createHandler } from '../../shared/handler.js';
import { paymentCreate, paymentReceipt } from './payments.js';
import { paymentSettle } from './settle.js';

export const actions = {
  'payment.create': paymentCreate,
  'payment.receipt': paymentReceipt,
  'payment.settle': paymentSettle,
};

export default createHandler(actions);
