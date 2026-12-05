// Escola tática: provas sorteadas e corrigidas no servidor.
import { createHandler } from '../../shared/handler.js';
import { start, submit } from './school.js';

export const actions = {
  'school.start': start,
  'school.submit': submit,
};

export default createHandler(actions);
