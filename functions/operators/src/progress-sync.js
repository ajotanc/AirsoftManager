// Recalcula as insígnias no servidor (onde o app não consegue fraudar).
import { syncBadges } from '../../shared/progress.js';
import { whoIs } from '../../shared/permissions.js';

const fail = (status, code, message) => ({ status, body: { ok: false, code, message } });
const forbidden = () => fail(403, 'forbidden', 'Você não tem permissão para esta ação.');

/** progress.sync: recalcula as insígnias do próprio operador (ou de outro, se o chamador for gestor). */
export async function syncProgress({ api, userId, payload }) {
  const target = payload?.operatorId || userId;
  if (target !== userId) {
    // sincronizar o progresso de outro operador é coisa de quem gere gente, confirma presença ou cuida do financeiro
    const { capabilities } = await whoIs(api, userId);
    if (!['operators.manage', 'events.checkin', 'finance.manage'].some((capability) => capabilities.has(capability))) return forbidden();
  }

  const { progress, newBadges } = await syncBadges(api, target);
  return { status: 200, body: { ok: true, progress, newBadges } };
}
