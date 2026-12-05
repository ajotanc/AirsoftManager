// Eventos: presença, convidados, cronograma, caronas, torneios, feedbacks e o aviso de evento novo.
import { createHandler } from '../../shared/handler.js';
import { eventHealth, guestSave, scheduleUpdate } from './access.js';
import { eventAnnounce, scheduleAnnounce, tournamentAnnounce } from './announce.js';
import { eventCheckin, eventCheckinGuest } from './checkin.js';
import { carpoolRespond, scheduleFinalize } from './scheduling.js';
import { feedbackLike, tournamentRegister } from './social.js';

export const actions = {
  'event.checkin': eventCheckin,
  'event.checkin_guest': eventCheckinGuest,
  'event.health': eventHealth,
  'event.announce': eventAnnounce,
  'schedule.announce': scheduleAnnounce,
  'tournament.announce': tournamentAnnounce,
  'guest.save': guestSave,
  'schedule.update': scheduleUpdate,
  'schedule.finalize': scheduleFinalize,
  'carpool.respond': carpoolRespond,
  'tournament.register': tournamentRegister,
  'feedback.like': feedbackLike,
};

export default createHandler(actions);
