// IA: textos dos comunicados do time.
import { createHandler } from '../../shared/handler.js';
import { generateBroadcast } from './broadcast.js';

export const actions = {
  'broadcast.generate': generateBroadcast,
};

export default createHandler(actions);
