import { FileText, Banknote, CreditCard, Package, Scissors, Calendar, TrendingUp, ArrowUpDown, AlertTriangle, AlertCircle, Coins, Flame, Zap, Sliders, ClipboardList, PackagePlus, TrendingDown } from "lucide-react";

export const REPORTS_LIST = [
  {
    id: "dre",
    title: "DRE",
    description: "Demonstrativo de Resultado do Exercício. Apresenta receitas, CMV e despesas operacionais para apurar o lucro líquido.",
    icon: FileText,
    category: "Financeiro",
    badgeColor: "bg-emerald-50 text-emerald-700 border-emerald-250 dark:bg-emerald-950/30 dark:text-emerald-400 dark:border-emerald-800/40",
    iconColor: "text-emerald-500"
  },
  {
    id: "caixa",
    title: "Caixa",
    description: "Conferência dos pagamentos por forma, período da operação, usuário que recebeu e profissional associado.",
    icon: Banknote,
    category: "Financeiro",
    badgeColor: "bg-emerald-50 text-emerald-700 border-emerald-250 dark:bg-emerald-950/30 dark:text-emerald-400 dark:border-emerald-800/40",
    iconColor: "text-emerald-500"
  },
  {
    id: "cartoes",
    title: "Cartões",
    description: "Relatório analítico de vendas e pagamentos por cartão, com conciliação de adquirentes e detalhamento de taxas.",
    icon: CreditCard,
    category: "Financeiro",
    badgeColor: "bg-emerald-50 text-emerald-700 border-emerald-250 dark:bg-emerald-950/30 dark:text-emerald-400 dark:border-emerald-800/40",
    iconColor: "text-emerald-500"
  },
  {
    id: "produtos",
    title: "Produtos",
    description: "Relatório de venda de produtos físicos, contendo quantidade vendida, faturamento, custo (CMV) e lucro bruto.",
    icon: Package,
    category: "Vendas",
    badgeColor: "bg-amber-50 text-amber-700 border-amber-250 dark:bg-amber-950/30 dark:text-amber-400 dark:border-amber-800/40",
    iconColor: "text-amber-500"
  },
  {
    id: "servicos",
    title: "Serviços",
    description: "Relatório de prestação de serviços, com quantidade realizada, faturamento, tempo de execução e ticket médio.",
    icon: Scissors,
    category: "Vendas",
    badgeColor: "bg-amber-50 text-amber-700 border-amber-250 dark:bg-amber-950/30 dark:text-amber-400 dark:border-amber-800/40",
    iconColor: "text-amber-500"
  },
  {
    id: "faturamento_diario",
    title: "Faturamento Diário",
    description: "Resumo por dia da agenda com clientes atendidos, valores de serviços e produtos e ticket médio.",
    icon: Calendar,
    category: "Vendas",
    badgeColor: "bg-amber-50 text-amber-700 border-amber-250 dark:bg-amber-950/30 dark:text-amber-400 dark:border-amber-800/40",
    iconColor: "text-amber-500"
  },
  {
    id: "faturamento_mensal",
    title: "Faturamento Mensal",
    description: "Compare mês a mês a frequência, as receitas de serviços e produtos e o ticket médio.",
    icon: Calendar,
    category: "Vendas",
    badgeColor: "bg-amber-50 text-amber-700 border-amber-250 dark:bg-amber-950/30 dark:text-amber-400 dark:border-amber-800/40",
    iconColor: "text-amber-500"
  },
  {
    id: "comparativo_desempenho",
    title: "Comparativo de Desempenho",
    description: "Dashboard interativo e análise horizontal de serviços e produtos entre dois períodos, com evolução, mix de receita, equipe e exportação.",
    icon: TrendingUp,
    category: "Vendas",
    badgeColor: "bg-amber-50 text-amber-700 border-amber-250 dark:bg-amber-950/30 dark:text-amber-400 dark:border-amber-800/40",
    iconColor: "text-amber-500"
  },
  {
    id: "agendamentos_cancelados",
    title: "Agendamentos Cancelados",
    description: "Consulta detalhada dos agendamentos cancelados, incluindo motivo do cancelamento, usuário responsável e data/hora do cancelamento.",
    icon: Calendar,
    category: "Vendas",
    badgeColor: "bg-rose-50 text-rose-700 border-rose-250 dark:bg-rose-950/30 dark:text-rose-455 dark:border-rose-800/40",
    iconColor: "text-rose-500"
  },
  {
    id: "resultado_consolidado",
    title: "Resultado Consolidado",
    description: "Visão consolidada do resultado operacional, unificando receitas de produtos e serviços frente aos custos e taxas.",
    icon: TrendingUp,
    category: "Rentabilidade",
    badgeColor: "bg-indigo-50 text-indigo-700 border-indigo-250 dark:bg-indigo-950/30 dark:text-indigo-400 dark:border-indigo-800/40",
    iconColor: "text-indigo-500"
  },
  {
    id: "rentabilidade_servicos",
    title: "Rentabilidade de Serviços",
    description: "Análise de lucratividade individual dos serviços oferecidos, calculando a margem real de cada procedimento.",
    icon: Scissors,
    category: "Rentabilidade",
    badgeColor: "bg-indigo-50 text-indigo-700 border-indigo-250 dark:bg-indigo-950/30 dark:text-indigo-400 dark:border-indigo-800/40",
    iconColor: "text-indigo-500"
  },
  {
    id: "rentabilidade_produtos",
    title: "Rentabilidade de Produtos",
    description: "Análise de lucratividade dos produtos vendidos, avaliando margens individuais e custos de aquisição.",
    icon: Package,
    category: "Rentabilidade",
    badgeColor: "bg-indigo-50 text-indigo-700 border-indigo-250 dark:bg-indigo-950/30 dark:text-indigo-400 dark:border-indigo-800/40",
    iconColor: "text-indigo-500"
  },
  {
    id: "analitico_vendas",
    title: "Analítico por Venda",
    description: "Detalhamento transacional por venda de produtos e serviços, identificando receitas, CMV, comissões e taxas de cada transação.",
    icon: FileText,
    category: "Financeiro",
    badgeColor: "bg-emerald-50 text-emerald-700 border-emerald-250 dark:bg-emerald-950/30 dark:text-emerald-400 dark:border-emerald-800/40",
    iconColor: "text-emerald-500"
  },
  {
    id: "estoque_atual",
    title: "Estoque Atual",
    description: "Visão detalhada do estoque físico de produtos por categoria, incluindo quantidades atuais, custo de aquisição e valor total em estoque.",
    icon: Package,
    category: "Estoque",
    badgeColor: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/30 dark:text-rose-455 dark:border-rose-800/40",
    iconColor: "text-rose-500"
  },
  {
    id: "estoque_movimentacao",
    title: "Movimentação de Estoque",
    description: "Histórico completo de entradas, saídas e ajustes manuais ou automáticos de estoque no período.",
    icon: ArrowUpDown,
    category: "Estoque",
    badgeColor: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/30 dark:text-rose-455 dark:border-rose-800/40",
    iconColor: "text-rose-500"
  },
  {
    id: "estoque_abaixo_minimo",
    title: "Abaixo do Estoque Mínimo",
    description: "Lista de produtos cuja quantidade física está abaixo do limite de segurança configurado (estoque mínimo).",
    icon: AlertTriangle,
    category: "Estoque",
    badgeColor: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/30 dark:text-rose-455 dark:border-rose-800/40",
    iconColor: "text-rose-500"
  },
  {
    id: "estoque_sem_estoque",
    title: "Sem Estoque (Zerados)",
    description: "Lista de produtos com saldo zerado ou negativo no estoque físico, com indicação do último movimento registrado.",
    icon: AlertCircle,
    category: "Estoque",
    badgeColor: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/30 dark:text-rose-455 dark:border-rose-800/40",
    iconColor: "text-rose-500"
  },
  {
    id: "estoque_valorizacao",
    title: "Valorização do Estoque",
    description: "Análise financeira do inventário, comparando o valor total sob preço de custo com o faturamento e lucro bruto potencial de venda.",
    icon: Coins,
    category: "Estoque",
    badgeColor: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/30 dark:text-rose-455 dark:border-rose-800/40",
    iconColor: "text-rose-500"
  },
  {
    id: "estoque_consumo_insumos",
    title: "Consumo de Insumos",
    description: "Relatório de materiais de consumo e insumos utilizados pelos profissionais na execução de serviços concluídos no período.",
    icon: Flame,
    category: "Estoque",
    badgeColor: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/30 dark:text-rose-455 dark:border-rose-800/40",
    iconColor: "text-rose-500"
  },
  {
    id: "estoque_mais_movimentados",
    title: "Mais Movimentados",
    description: "Ranking dos produtos com maior volume de fluxo de estoque (entradas e saídas combinadas) no período.",
    icon: Zap,
    category: "Estoque",
    badgeColor: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/30 dark:text-rose-455 dark:border-rose-800/40",
    iconColor: "text-rose-500"
  },
  {
    id: "estoque_sem_movimentacao",
    title: "Sem Movimentação (Giro Lento)",
    description: "Produtos que não registraram nenhuma movimentação de estoque física durante o período selecionado.",
    icon: Calendar,
    category: "Estoque",
    badgeColor: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/30 dark:text-rose-455 dark:border-rose-800/40",
    iconColor: "text-rose-500"
  },
  {
    id: "estoque_historico_ajustes",
    title: "Histórico de Ajustes Manuais",
    description: "Relação de correções manuais de estoque efetuadas por usuários, detalhando quantidade anterior, ajustada e observações.",
    icon: Sliders,
    category: "Estoque",
    badgeColor: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/30 dark:text-rose-455 dark:border-rose-800/40",
    iconColor: "text-rose-500"
  },
  {
    id: "estoque_inventario",
    title: "Conferência de Inventário",
    description: "Relatório de apoio para contagem física de estoque, apresentando quantidade do sistema e campos para anotação de diferenças.",
    icon: ClipboardList,
    category: "Estoque",
    badgeColor: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/30 dark:text-rose-455 dark:border-rose-800/40",
    iconColor: "text-rose-500"
  },
  {
    id: "estoque_entradas",
    title: "Entradas de Produtos",
    description: "Relação completa das entradas de mercadorias no estoque, com fornecedores, notas fiscais, usuário responsável, itens e valores.",
    icon: PackagePlus,
    category: "Estoque",
    badgeColor: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-455 dark:border-emerald-800/40",
    iconColor: "text-emerald-500"
  },
  {
    id: "estoque_perdas_quebras",
    title: "Perdas e Quebras",
    description: "Consolidado de ajustes de estoque negativos decorrentes de desperdícios, quebras, validades expiradas ou roubos.",
    icon: TrendingDown,
    category: "Estoque",
    badgeColor: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/30 dark:text-rose-455 dark:border-rose-800/40",
    iconColor: "text-rose-500"
  },
  {
    id: "estoque_variacao_preco",
    title: "Variação de Preço de Produtos",
    description: "Análise da oscilação dos preços de custo das mercadorias ao longo do tempo, comparando o valor unitário das entradas por produto e fornecedor.",
    icon: TrendingUp,
    category: "Estoque",
    badgeColor: "bg-amber-50 text-amber-700 border-amber-250 dark:bg-amber-950/30 dark:text-amber-400 dark:border-amber-800/40",
    iconColor: "text-amber-500"
  }
];

// Expande os grupos antigos sem sobrescrever decisões individuais.
const groups = {
  "relatorios.vendas": [
    "relatorios.produtos",
    "relatorios.servicos",
    "relatorios.faturamento_diario",
    "relatorios.faturamento_mensal",
    "relatorios.comparativo_desempenho"
  ],
  "relatorios.operacional": [
    "relatorios.resultado_consolidado",
    "relatorios.rentabilidade_servicos",
    "relatorios.rentabilidade_produtos",
    "relatorios.analitico_vendas"
  ],
  "relatorios.estoque": [
    "relatorios.estoque_atual",
    "relatorios.estoque_movimentacao",
    "relatorios.estoque_abaixo_minimo",
    "relatorios.estoque_sem_estoque",
    "relatorios.estoque_valorizacao",
    "relatorios.estoque_consumo_insumos",
    "relatorios.estoque_mais_movimentados",
    "relatorios.estoque_sem_movimentacao",
    "relatorios.estoque_historico_ajustes",
    "relatorios.estoque_inventario",
    "relatorios.estoque_entradas",
    "relatorios.estoque_perdas_quebras",
    "relatorios.estoque_variacao_preco"
  ]
};

export function expandReportPermissions(permissions) {
  const result = { ...permissions };
  for (const [group, keys] of Object.entries(groups)) {
    if (!Object.hasOwn(result, group)) continue;
    for (const key of keys) {
      if (!Object.hasOwn(result, key)) result[key] = result[group] === true;
    }
    delete result[group];
  }
  return result;
}

export const getReportPermKey = id => "relatorios." + (id === "agendamentos_cancelados" ? "cancelados" : id);

const reportKeys = new Map(REPORTS_LIST.map(({ id }) => [id, getReportPermKey(id)]));
const legacyGroup = new Map(Object.entries(groups).flatMap(([group, keys]) => keys.map(key => [key, group])));

export function canViewReport(user, id) {
  const key = reportKeys.get(id);
  if (!key) return false;
  if (user?.role === "admin") return true;
  const permissions = user?.perfil?.permissoes;
  if (!permissions) return false;
  if (Object.hasOwn(permissions, key)) return permissions[key] === true;
  const group = legacyGroup.get(key);
  return !!group && permissions[group] === true;
}

export const hasReports = user => REPORTS_LIST.some(report => canViewReport(user, report.id));
