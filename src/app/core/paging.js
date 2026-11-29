// Supabase devuelve como máximo 1000 filas por consulta y corta el resto sin avisar.
// `fetchAll` pide página por página. `build` crea la consulta de nuevo en cada vuelta y debe llevar un orden estable.
export async function fetchAll(build, size = 1000, maxPages = 20) {
  const rows = [];
  for (let page = 0; page < maxPages; page++) {
    const result = await build().range(page * size, (page + 1) * size - 1);
    if (result.error) return result;
    const data = result.data || [];
    rows.push(...data);
    if (data.length < size) break;
  }
  return { data: rows, error: null };
}
