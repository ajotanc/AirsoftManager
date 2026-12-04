// Escritas em linhas de outros operadores que não dão para resolver só com permissão de linha: feito aqui, no servidor.
const fail = (status, code, message) => ({ status, body: { ok: false, code, message } });
const equal = (attribute, value) => ({ method: 'equal', attribute, values: [value] });
const notFound = (error) => {
  if (error.status === 404) return null;
  throw error;
};

/** feedback.like: curte ou descurte um feedback (o operador só mexe no próprio id na lista de curtidas). */
export async function feedbackLike({ api, userId, payload }) {
  const { feedbackId } = payload ?? {};
  if (typeof feedbackId !== 'string') return fail(400, 'invalid_payload', 'Envie o feedback.');

  const feedback = await api.get('feedbacks', feedbackId).catch(notFound);
  if (!feedback) return fail(404, 'not_found', 'Feedback não encontrado.');
  const likes = feedback.likes ?? [];
  const next = likes.includes(userId) ? likes.filter((id) => id !== userId) : [...likes, userId];
  return { status: 200, body: { ok: true, feedback: await api.update('feedbacks', feedbackId, { likes: next }) } };
}

/**
 * tournament.register: inscreve o próprio operador. Torneio gratuito já confirma; torneio pago fica pendente até o financeiro
 * confirmar o pagamento (payment.settle). O app não escolhe o status, e uma inscrição confirmada nunca volta para pendente.
 */
export async function tournamentRegister({ api, userId, payload }) {
  const { tournamentId } = payload ?? {};
  if (typeof tournamentId !== 'string') return fail(400, 'invalid_payload', 'Envie o torneio.');

  const tournament = await api.get('tournaments', tournamentId).catch(notFound);
  if (!tournament) return fail(404, 'not_found', 'Torneio não encontrado.');
  const status = tournament.is_paid ? 'pending' : 'confirmed';

  const [existing] = await api.listAll('tournament_registrations', equal('tournament', tournamentId), equal('operator', userId));
  if (existing && (existing.status === 'confirmed' || existing.status === status)) return { status: 200, body: { ok: true, registration: existing } };
  // inscrição nova ou pendente que vai virar confirmada: só com o torneio aberto
  if (tournament.status !== 'open') return fail(409, 'closed', 'As inscrições deste torneio estão encerradas.');
  if (existing) {
    return { status: 200, body: { ok: true, registration: await api.update('tournament_registrations', existing.$id, { status }) } };
  }
  const registration = await api.create('tournament_registrations', { tournament: tournamentId, operator: userId, status });
  return { status: 200, body: { ok: true, registration } };
}
