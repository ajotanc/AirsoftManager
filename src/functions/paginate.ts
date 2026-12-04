/**
 * Lê todas as páginas de uma listagem. O Appwrite devolve poucas linhas por vez; sem isso, listas grandes ficam cortadas.
 * `fetchPage(offset)` devolve { rows, total } de uma página; para quando a página vem incompleta.
 */
export async function paginate<T>(
  fetchPage: (offset: number) => Promise<{ rows: T[]; total: number }>,
  pageSize = 100,
): Promise<{ rows: T[]; total: number }> {
  const rows: T[] = [];
  let total = 0;
  for (let offset = 0; ; offset += pageSize) {
    const page = await fetchPage(offset);
    total = page.total;
    rows.push(...page.rows);
    if (page.rows.length < pageSize) return { rows, total: Math.max(total, rows.length) };
  }
}
