import { normalizeText } from "./groupCatalog";

const normalizeDocument = (value) => value.replace(/[\s./-]/g, "").toUpperCase();

export function fornecedorOption({ id, nome_razosocial, cpf_cnpj }) {
  const document = cpf_cnpj?.trim() || "";
  return {
    value: id,
    label: document ? `${nome_razosocial} · ${document}` : nome_razosocial,
    name: nome_razosocial,
    document: normalizeDocument(document)
  };
}

export function filterFornecedor(option, query) {
  const term = query.trim();
  const document = normalizeDocument(term);
  return normalizeText(option.name).includes(normalizeText(term))
    || (document !== "" && option.document.includes(document));
}
