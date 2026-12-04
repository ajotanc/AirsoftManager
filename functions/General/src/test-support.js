// Só para os testes: a tabela `roles` com os cargos padrão, no formato que a função lê.
import { DEFAULT_ROLES } from './capabilities.js';

export const ROLE_ROWS = Object.fromEntries(DEFAULT_ROLES.map((role) => [role.key, { $id: role.key, name: role.name, capabilities: [...role.capabilities], system: role.system, locked: role.locked }]));
