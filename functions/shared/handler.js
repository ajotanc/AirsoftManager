// Entrada padrão das funções: o app chama com { action, payload } por usuário logado; cada ação é um item de `actions`.
import { createApi } from './appwrite.js';

/**
 * `publicActions` não exigem login. `schedule` é a rotina do cron do Appwrite; numa função sem ações (que ninguém do app executa),
 * qualquer disparo roda a rotina.
 */
export function createHandler(actions, { publicActions = [], schedule } = {}) {
  return async (context) => {
    const { req, res, error } = context;
    const run = async (name, job) => {
      try {
        const { status, body } = await job();
        return res.json(body, status);
      } catch (err) {
        error(`${name}: ${err.stack || err.message}`);
        return res.json({ ok: false, code: 'server_error', message: 'Não foi possível concluir agora. Tente novamente.' }, 500);
      }
    };
    const reply = (status, code, message) => res.json({ ok: false, code, message }, status);

    if (schedule && (req.headers['x-appwrite-trigger'] === 'schedule' || Object.keys(actions).length === 0)) {
      return run('schedule', async () => {
        const result = await schedule(createApi(context));
        context.log(JSON.stringify(result));
        return { status: 200, body: { ok: true, ...result } };
      });
    }

    let body;
    try {
      body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.bodyJson ?? req.body ?? {};
    } catch {
      return reply(400, 'invalid_json', 'Corpo da requisição inválido.');
    }
    const userId = req.headers['x-appwrite-user-id'];
    if (!userId && !publicActions.includes(body.action)) return reply(401, 'unauthenticated', 'Entre na sua conta para continuar.');
    if (!Object.hasOwn(actions, body.action)) return reply(400, 'unknown_action', 'Ação desconhecida.');
    return run(body.action, () => actions[body.action]({ api: createApi(context), userId, payload: body.payload }));
  };
}
