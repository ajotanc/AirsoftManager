// Função de uso geral: tratativas que precisam rodar no servidor (onde o app não consegue fraudar).
// Chamada pelo app com { action, payload } por usuário logado; cada ação é um item de `actions`.
import { createApi } from './appwrite.js';
import * as school from './school.js';
import * as security from './security.js';
import { generateBroadcast } from './broadcast.js';
import { feedbackLike, tournamentRegister } from './social.js';
import { rowCreate } from './ownership.js';
import { roleDelete, roleSave } from './roles.js';
import { arsenalVerify, eventHealth, guestSave, ratingDelete, ratingSave, scheduleUpdate } from './access.js';
import { carpoolRespond, scheduleFinalize } from './scheduling.js';
import { monthlyFee } from './monthly.js';
import { eventCheckin, eventCheckinGuest, paymentSettle, syncProgress } from './operations.js';

/** Para criar uma ação nova: adicione aqui uma função ({ api, userId, payload }) => ({ status, body }). */
const actions = {
  ping: async () => ({ status: 200, body: { ok: true, pong: true } }),
  'school.start': school.start,
  'school.submit': school.submit,
  'progress.sync': syncProgress,
  'event.checkin': eventCheckin,
  'event.checkin_guest': eventCheckinGuest,
  'payment.settle': paymentSettle,
  'broadcast.generate': generateBroadcast,
  'row.create': rowCreate,
  'role.save': roleSave,
  'role.delete': roleDelete,
  'rating.save': ratingSave,
  'rating.delete': ratingDelete,
  'guest.save': guestSave,
  'schedule.update': scheduleUpdate,
  'event.health': eventHealth,
  'arsenal.verify': arsenalVerify,
  'feedback.like': feedbackLike,
  'schedule.finalize': scheduleFinalize,
  'carpool.respond': carpoolRespond,
  'tournament.register': tournamentRegister,
  'operator.register': security.operatorRegister,
  'operator.save': security.operatorSave,
  'operator.manage': security.operatorManage,
  'payment.create': security.paymentCreate,
  'payment.receipt': security.paymentReceipt,
};

// ações que não exigem login (página pública do QR do equipamento)
const PUBLIC_ACTIONS = new Set(['arsenal.verify']);

export default async function (context) {
  const { req, res, error } = context;

  // agendamento do Appwrite (todo dia 1): gera as mensalidades do mês
  if (req.headers['x-appwrite-trigger'] === 'schedule') {
    try {
      const result = await monthlyFee(createApi(context), { amount: Number.parseFloat(process.env.MONTHLY_FEE), dueDay: Number.parseInt(process.env.DUE_DATE, 10) });
      context.log(`Mensalidades ${result.reference}: ${result.created} criadas, ${result.skipped} já existiam.`);
      return res.json({ ok: true, ...result });
    } catch (err) {
      error(`monthly_fee: ${err.stack || err.message}`);
      return res.json({ ok: false, code: 'server_error', message: err.message }, 500);
    }
  }

  let body;
  try {
    body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.bodyJson ?? req.body ?? {};
  } catch {
    return res.json({ ok: false, code: 'invalid_json', message: 'Corpo da requisição inválido.' }, 400);
  }

  const userId = req.headers['x-appwrite-user-id'];
  if (!userId && !PUBLIC_ACTIONS.has(body.action)) return res.json({ ok: false, code: 'unauthenticated', message: 'Entre na sua conta para continuar.' }, 401);

  const handler = actions[body.action];
  if (!handler) return res.json({ ok: false, code: 'unknown_action', message: 'Ação desconhecida.' }, 400);

  try {
    const { status, body: result } = await handler({ api: createApi(context), userId, payload: body.payload });
    return res.json(result, status);
  } catch (err) {
    error(`${body.action}: ${err.stack || err.message}`);
    return res.json({ ok: false, code: 'server_error', message: 'Não foi possível concluir agora. Tente novamente.' }, 500);
  }
}
