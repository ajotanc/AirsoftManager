import { describe, expect, it } from 'vitest';
import { operatorRegister } from './operators.js';
import { rowCreate } from './ownership.js';
import { grantXp } from '../../shared/progress.js';
import { byId, memoryApi } from '../../shared/test-support.js';

const person = ($id, role = 'operator') => ({ $id, role, status: true, codename: $id });

describe('avisos de operadores', () => {
  it('cadastro novo avisa quem gere operadores', async () => {
    const api = memoryApi({ operators: byId(person('adm', 'admin'), person('a')) });
    await operatorRegister({ api, userId: 'novo', payload: { role: 'visitor', data: { codename: 'Novato' } } });
    expect(api.sent()).toHaveLength(1);
    expect(api.sent()[0]).toMatchObject({ operator: 'adm', body: 'Novato se cadastrou como Visitante e aguarda aprovação.' });
  });

  it('pedido de carona avisa o motorista', async () => {
    const api = memoryApi({ operators: byId(person('motorista'), person('a')), carpools: byId({ $id: 'c1', vehicle: { driver: 'motorista' }, event: { $id: 'e1', title: 'Missão' } }) });
    await rowCreate({ api, userId: 'a', payload: { table: 'carpool_requests', data: { requester: 'a', carpool: 'c1', status: 'pending' } } });
    expect(api.sent()[0]).toMatchObject({ operator: 'motorista', body: 'a pediu uma vaga na sua carona para Missão.' });
  });

  it('subir de nível avisa o próprio operador; XP sem mudar de nível, não', async () => {
    const api = memoryApi({ operators: byId(person('a')), operator_progress: byId({ $id: 'a', xp: 0, level: 1, prestige: 0, badges: [] }) });
    await grantXp(api, 'a', 50);
    expect(api.sent()).toEqual([]);
    await grantXp(api, 'a', 200);
    expect(api.sent()[0]).toMatchObject({ operator: 'a', body: 'Você chegou ao nível 2.' });
  });
});
