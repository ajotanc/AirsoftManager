import { describe, expect, it } from 'vitest'
import { compare, rewriteRow } from './import.mjs'

const from = { endpoint: 'https://cloud.test/v1', project: 'old' }
const to = { endpoint: 'https://new.test/v1', project: 'new' }
const url = (side) => `${side.endpoint}/storage/buckets/b/files/f/view?project=${side.project}&v=1`

describe('importação do Cloud', () => {
  it('troca só os links de arquivo da origem, inclusive em listas', () => {
    const row = { $id: '1', avatar: url(from), photos: [url(from), 'x'], site: 'https://cloud.test/other', age: 3, empty: null }
    expect(rewriteRow(row, from, to)).toEqual({ avatar: url(to), photos: [url(to), 'x'] })
    expect(rewriteRow({ avatar: url(to), photos: ['x'] }, from, to)).toEqual({})
  })

  it('aponta itens faltando, sobrando, datas e valores diferentes', () => {
    const source = [{ $id: 'a', $createdAt: '1', name: 'x', gone: 1, team: { $id: 't' } }, { $id: 'b' }]
    const target = [{ $id: 'a', $createdAt: '2', name: 'x', team: 't' }, { $id: 'c' }]
    expect(compare(source, target)).toEqual({ missing: ['b'], extra: ['c'], changed: { $createdAt: 1 }, absent: ['gone'] })
  })
})
