import { describe, expect, it } from 'vitest';
import { CAPABILITIES, CAPABILITY_KEYS, DEFAULT_ROLES, capabilityLabel, isValidRoleKey, sanitizeCapabilities } from './capabilities.js';

describe('catálogo de capacidades', () => {
  it('chaves únicas e rótulos válidos no Appwrite (letras e números, até 36, sem repetir)', () => {
    expect(new Set(CAPABILITY_KEYS).size).toBe(CAPABILITY_KEYS.length);
    const labels = CAPABILITY_KEYS.map(capabilityLabel);
    for (const label of labels) expect(label).toMatch(/^[a-zA-Z0-9]{1,36}$/);
    expect(new Set(labels).size).toBe(labels.length);
    expect(capabilityLabel('events.manage')).toBe('cEventsManage');
    expect(capabilityLabel('operators.personal_data')).toBe('cOperatorsPersonalData');
  });

  it('toda capacidade tem grupo, nome e descrição', () => {
    for (const capability of CAPABILITIES) {
      expect(capability.group, capability.key).toBeTruthy();
      expect(capability.label, capability.key).toBeTruthy();
      expect(capability.description, capability.key).toBeTruthy();
    }
  });
});

describe('cargos padrão', () => {
  const byKey = Object.fromEntries(DEFAULT_ROLES.map((role) => [role.key, role]));

  it('só usam capacidades que existem', () => {
    for (const role of DEFAULT_ROLES) {
      expect(role.capabilities.filter((key) => !CAPABILITY_KEYS.includes(key)), role.key).toEqual([]);
      expect(new Set(role.capabilities).size, role.key).toBe(role.capabilities.length);
    }
  });

  it('Administrador tem tudo e é travado; operador, recruta e visitante são do sistema', () => {
    expect(byKey.admin).toMatchObject({ locked: true, system: true });
    expect([...byKey.admin.capabilities].sort()).toEqual([...CAPABILITY_KEYS].sort());
    for (const key of ['operator', 'recruit', 'visitor']) expect(byKey[key], key).toMatchObject({ system: true, locked: false });
    expect(byKey.recruit.capabilities).toEqual([]);
    expect(byKey.visitor.capabilities).toEqual([]);
    expect(byKey.operator.capabilities).toEqual(['school.view']);
    expect(DEFAULT_ROLES.map((role) => role.key)).toEqual(expect.arrayContaining(['admin', 'administrative', 'financial', 'event', 'media', 'armorer', 'uniform', 'operator', 'recruit', 'visitor']));
  });

  it('a escola é de todos, menos recruta, visitante e instrutor', () => {
    const withSchool = DEFAULT_ROLES.filter((role) => role.capabilities.includes('school.view')).map((role) => role.key).sort();
    expect(withSchool).toEqual(DEFAULT_ROLES.map((role) => role.key).filter((key) => !['recruit', 'visitor', 'instructor'].includes(key)).sort());
  });

  it('Mídia cria eventos e vê aniversariantes e operadores, sem mexer em dinheiro nem em gente; só o Administrador gere cargos e configurações', () => {
    expect([...byKey.media.capabilities].sort()).toEqual(['birthdays.view', 'events.manage', 'events.view', 'operators.view', 'school.view'].sort());
    expect(byKey.media.capabilities).not.toContain('finance.manage');
    expect(byKey.media.capabilities).not.toContain('operators.manage');
    const rolesManagers = DEFAULT_ROLES.filter((role) => role.capabilities.includes('roles.manage')).map((role) => role.key);
    expect(rolesManagers).toEqual(['admin']);
    expect(DEFAULT_ROLES.filter((role) => role.capabilities.includes('settings.manage')).map((role) => role.key)).toEqual(['admin']);
  });

  it('gestão administrativa vê operadores, eventos e aniversariantes, mas não mexe em dinheiro', () => {
    expect(byKey.administrative.capabilities).toEqual(expect.arrayContaining(['operators.view', 'events.view', 'birthdays.view']));
    expect(byKey.administrative.capabilities).not.toContain('finance.manage');
  });
});

describe('validações', () => {
  it('chave de cargo novo', () => {
    for (const key of ['voluntario', 'lider_1', 'a1']) expect(isValidRoleKey(key), key).toBe(true);
    for (const key of ['', 'A', '1abc', 'com espaço', 'acentuação', 'x'.repeat(37), undefined]) expect(isValidRoleKey(key), String(key)).toBe(false);
  });

  it('descarta capacidade desconhecida e repetida', () => {
    expect(sanitizeCapabilities(['events.view', 'events.view', 'hackear.tudo', 42])).toEqual(['events.view']);
    expect(sanitizeCapabilities('events.view')).toEqual([]);
  });
});
