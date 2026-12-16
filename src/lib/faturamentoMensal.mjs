// A API diária já inclui os dias sem movimento e ordena por data.
export function agruparFaturamentoMensal(dias) {
  const meses = new Map();
  for (const dia of dias) {
    const chave = dia.data.slice(0, 7);
    if (!meses.has(chave)) meses.set(chave, { data: chave + "-01", frequencia: 0, servicos: 0, produtos: 0 });
    const mes = meses.get(chave);
    mes.frequencia += dia.frequencia;
    mes.servicos += Math.round(dia.valor_servicos * 100);
    mes.produtos += Math.round(dia.valor_produtos * 100);
  }
  return Array.from(meses.values(), ({ data, frequencia, servicos, produtos }) => {
    const centavos = servicos + produtos;
    return {
      data, frequencia, valor_servicos: servicos / 100, valor_produtos: produtos / 100,
      total: centavos / 100,
      media: frequencia ? Math.round(centavos / frequencia) / 100 : 0
    };
  });
}

export function mesesDoPeriodo(inicio, fim) {
  if (!inicio || !fim || inicio > fim) return [];
  const meses = [];
  const cursor = new Date(inicio.slice(0, 7) + "-01T12:00:00Z");
  const limite = new Date(fim + "T12:00:00Z");
  while (cursor <= limite) {
    meses.push(cursor.toISOString().slice(0, 7));
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
  return meses;
}

export function filtrarFaturamento(relatorio, meses) {
  if (!meses.length) return relatorio;
  const selecionados = new Set(meses);
  const dias = relatorio.dias.filter(dia => selecionados.has(dia.data.slice(0, 7)));
  const totais = { frequencia: 0, valor_servicos: 0, valor_produtos: 0, total: 0, media: 0 };
  for (const dia of dias) {
    totais.frequencia += dia.frequencia;
    totais.valor_servicos += Math.round(dia.valor_servicos * 100);
    totais.valor_produtos += Math.round(dia.valor_produtos * 100);
  }
  const centavos = totais.valor_servicos + totais.valor_produtos;
  totais.valor_servicos /= 100;
  totais.valor_produtos /= 100;
  totais.total = centavos / 100;
  totais.media = totais.frequencia ? Math.round(centavos / totais.frequencia) / 100 : 0;
  return { dias, totais };
}
