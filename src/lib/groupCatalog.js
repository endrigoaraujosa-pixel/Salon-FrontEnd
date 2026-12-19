export const normalizeText = (str) => !str ? "" : str.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function groupCatalog(items, categories, search, category, extraField) {
  const term = normalizeText(search);
  const groups = new Map(categories.map(({ id, nome }) => [id, { id, nome, items: [] }]));
  const other = { id: "none", nome: "Sem Categoria", items: [] };

  for (const item of items) {
    const id = item.categoria_id;
    if (category !== "all" && category !== id && !(category === "none" && !id)) continue;
    if (term && !normalizeText(item.nome).includes(term) && !normalizeText(item[extraField]).includes(term)) continue;
    const group = groups.get(id) ?? other;
    group.items.push(item);
  }

  return [...groups.values(), other].filter(group => group.items.length > 0);
}
