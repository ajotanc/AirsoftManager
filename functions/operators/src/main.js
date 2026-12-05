// Operadores: cadastro, perfil, cargos, notas, insígnias, linhas próprias e a verificação pública de equipamento.
import { createHandler } from '../../shared/handler.js';
import { arsenalVerify, ratingDelete, ratingSave } from './access.js';
import { operatorManage, operatorRegister, operatorSave } from './operators.js';
import { rowCreate } from './ownership.js';
import { syncProgress } from './progress-sync.js';
import { roleDelete, roleSave } from './roles.js';

export const actions = {
  'operator.register': operatorRegister,
  'operator.save': operatorSave,
  'operator.manage': operatorManage,
  'role.save': roleSave,
  'role.delete': roleDelete,
  'rating.save': ratingSave,
  'rating.delete': ratingDelete,
  'progress.sync': syncProgress,
  'row.create': rowCreate,
  'arsenal.verify': arsenalVerify,
};

export default createHandler(actions, { publicActions: ['arsenal.verify'] });
