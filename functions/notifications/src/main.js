// Notificações push: inscrição dos aparelhos, comunicados e o cron diário (aniversariantes e lembretes).
import { createHandler } from '../../shared/handler.js';
import { birthdays, broadcastNotify, pushSubscribe, pushUnsubscribe } from './push.js';
import { reminders } from './reminders.js';

export const actions = {
  'push.subscribe': pushSubscribe,
  'push.unsubscribe': pushUnsubscribe,
  'broadcast.notify': broadcastNotify,
};

export default createHandler(actions, { schedule: async (api) => ({ ...(await birthdays(api)), ...(await reminders(api)) }) });
