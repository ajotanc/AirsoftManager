// Financeiro: cobranças, comprovantes e confirmação de pagamentos.
import { createHandler } from '../../shared/handler.js';
import { paymentCreate, paymentReceipt } from './payments.js';
import { paymentSettle } from './settle.js';
import { benefitDelete, benefitSave } from './benefits.js';

export const actions = {
  'payment.create': paymentCreate,
  'payment.receipt': paymentReceipt,
  'payment.settle': paymentSettle,
  'benefit.save': benefitSave,
  'benefit.delete': benefitDelete,
};

export default createHandler(actions);
