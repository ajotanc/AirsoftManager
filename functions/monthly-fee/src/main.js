// Mensalidades do mês (cron no dia 1). Ninguém do app tem permissão de executar esta função.
import { createHandler } from '../../shared/handler.js';
import { monthlyFee } from './monthly.js';

export const actions = {};

export default createHandler(actions, {
  schedule: (api) => monthlyFee(api, { amount: Number.parseFloat(process.env.MONTHLY_FEE), dueDay: Number.parseInt(process.env.DUE_DATE, 10) }),
});
