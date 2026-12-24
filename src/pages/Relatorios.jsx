import { REPORTS_LIST, canViewReport } from "../lib/reportAccess";
import '../styles/mobile-records.css';
import { agruparFaturamentoMensal, filtrarFaturamento, mesesDoPeriodo } from "../lib/faturamentoMensal.mjs";
import PageLoadState from "../components/PageLoadState";
import "../styles/notas-entrada.css";
import { flushSync } from "react-dom";
import React, { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import http from "../api";
import { useAuth } from "../auth";
import { toast } from "../components/ui/sonner";
import { AGENDA_TIME_ZONE, formatAgendaDate, formatAgendaDateTime, getAgendaTodayDate, getAgendaMonthStart, getAgendaDaysAgo, getAgendaWeekStart } from "../lib/date.js";
import { PageHeader } from "../components/Page";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../components/ui/tabs";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "../components/ui/select";
import SearchableSelect from "../components/SearchableSelect";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger } from "../components/ui/dialog";
import { Popover, PopoverTrigger, PopoverContent } from "../components/ui/popover";
import { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider } from "../components/ui/tooltip";
import { FileText, Banknote, Package, TrendingUp, TrendingDown, User, Printer, Search, ArrowUpDown, Tag, Scissors, Clock, HelpCircle, Filter, ArrowLeft, AlertTriangle, AlertCircle, Coins, Flame, Zap, Calendar, Sliders, ClipboardList, Eye, CreditCard, ChevronLeft, ChevronRight, Percent, ChevronDown } from "lucide-react";
import { ResponsiveContainer, CartesianGrid, XAxis, YAxis, Tooltip as ChartTooltip, Legend, BarChart, Bar, LineChart, Line, PieChart, Pie, Cell } from "recharts";

const fmtBRL = (n) => (n || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const fmtDT = (s) => s ? formatAgendaDateTime(s) : "—";

const ajudasComparativo = {
  faturamento_total: "Quanto o salão faturou no período? Some os serviços dos atendimentos concluídos e os produtos das vendas pagas.",
  receita_servicos: "Quanto renderam os serviços dos atendimentos concluídos? Some o valor de cada serviço realizado na data do atendimento.",
  receita_produtos: "Quanto o salão faturou com produtos? Some os produtos das vendas pagas, usando a data da venda.",
  quantidade_total: "Quantos atendimentos foram concluídos e quantas vendas foram pagas? Cada atendimento conta uma vez, mesmo com vários serviços.",
  ticket_medio: "Quanto o salão faturou, em média, por atendimento ou venda? Divida o faturamento total pelo número de operações finalizadas.",
  taxa_conversao: "A Taxa de Conversão mostra o percentual de atendimentos finalizados e vendas pagas dentro do período selecionado. Os registros cancelados não são considerados no cálculo."
};

const formatKpi = (key, value) => {
  if (key === "taxa_conversao") return Number(value || 0).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + "%";
  if (key === "quantidade_total") return Number(value || 0).toLocaleString("pt-BR");
  return fmtBRL(value);
};

function ExemploIndicador({ indicador, periodo }) {
  const p = periodo;
  const numero = n => n.toLocaleString("pt-BR");
  const resultado = <strong>{formatKpi(indicador, p[indicador])}</strong>;
  const atendimentos = p.atendimentos_concluidos;
  const vendas = p.vendas_pagas;
  const finalizadas = p.operacoes_finalizadas;
  const validas = p.operacoes_validas;
  const quantidade = (n, singular, plural) => numero(n) + " " + (n === 1 ? singular : plural);
  switch (indicador) {
    case "faturamento_total":
      return <>
        <p>O salão faturou {fmtBRL(p.receita_servicos)} em serviços e {fmtBRL(p.receita_produtos)} em produtos.</p>
        <p>{fmtBRL(p.receita_servicos)} + {fmtBRL(p.receita_produtos)} = {resultado}</p>
      </>;
    case "receita_servicos":
      if (atendimentos == null) return <>A receita de serviços é de {resultado}.</>;
      if (!atendimentos) return <>Nenhum atendimento foi concluído. A receita de serviços é de {resultado}.</>;
      return <>Com {quantidade(atendimentos, "atendimento concluído", "atendimentos concluídos")}, o salão faturou {resultado} em serviços.</>;
    case "receita_produtos":
      if (vendas == null) return <>A receita de produtos é de {resultado}.</>;
      if (!vendas) return <>Nenhuma venda foi paga. A receita de produtos é de {resultado}.</>;
      return <>Com {quantidade(vendas, "venda paga", "vendas pagas")}, o salão faturou {resultado} em produtos.</>;
    case "quantidade_total": {
      if (!p.quantidade_total) return <>Nenhum atendimento foi concluído e nenhuma venda foi paga.</>;
      if (atendimentos == null || vendas == null) return <>Total de operações finalizadas: {resultado}.</>;
      const agrupadas = atendimentos + vendas - p.quantidade_total;
      return <>
        <p>O salão registrou {quantidade(atendimentos, "atendimento concluído", "atendimentos concluídos")} e {quantidade(vendas, "venda paga", "vendas pagas")}.</p>
        {agrupadas > 0 && <p>Para evitar contar duas vezes, descontamos {quantidade(agrupadas, "venda vinculada", "vendas vinculadas")}.</p>}
        <p>{numero(atendimentos)} + {numero(vendas)}{agrupadas > 0 && <> − {numero(agrupadas)}</>} = {resultado} {p.quantidade_total === 1 ? "operação" : "operações"}</p>
      </>;
    }
    case "ticket_medio":
      if (!p.quantidade_total) return <>Sem operações finalizadas para calcular a média.</>;
      return <>
        <p>O salão faturou {fmtBRL(p.faturamento_total)} em {quantidade(p.quantidade_total, "operação", "operações")}.</p>
        <p>{fmtBRL(p.faturamento_total)} ÷ {numero(p.quantidade_total)} = {resultado} por operação</p>
      </>;
    case "taxa_conversao": {
      if (validas == null || finalizadas == null) return <>A taxa de conversão é de {resultado}.</>;
      if (!validas) return <>Sem registros válidos para calcular a taxa.</>;
      const pendentes = validas - finalizadas;
      const detalhar = atendimentos > 0 && vendas > 0 && atendimentos + vendas === finalizadas;
      return <>
        <p>
          {validas === 1 ? (finalizadas ? "O único registro válido foi finalizado." : "O único registro válido ainda está pendente.") : <>
            De {numero(validas)} registros válidos, {detalhar
              ? <>{quantidade(atendimentos, "atendimento foi finalizado", "atendimentos foram finalizados")} e {quantidade(vendas, "venda foi paga", "vendas foram pagas")}</>
              : quantidade(finalizadas, "foi finalizado", "foram finalizados")}.
            {pendentes > 0 && <> {quantidade(pendentes, "registro ainda está pendente", "registros ainda estão pendentes")}.</>}
          </>}
        </p>
        <p>{numero(finalizadas)} ÷ {numero(validas)} × 100 = {resultado}</p>
      </>;
    }
    default:
      return null;
  }
}

function AjudaIndicador({ indicador, dados }) {
  return (
    <div className="space-y-2">
      <p>{ajudasComparativo[indicador]}</p>
      {indicador === "taxa_conversao" && <p>Divida os registros finalizados pelo total de registros válidos e multiplique por 100.</p>}
      {dados?.atual && dados?.anterior && (
        <div className="space-y-2 rounded-lg bg-zinc-50 p-2.5 text-xs leading-relaxed tabular-nums dark:bg-zinc-800">
          <p className="font-semibold">Exemplo com os dados do relatório</p>
          {["atual", "anterior"].map(periodo => {
            const datas = dados.periodos?.[periodo];
            return (
              <div key={periodo} className="space-y-1 border-t border-zinc-200 pt-2 dark:border-zinc-700">
                <p className="font-semibold text-[#456957] dark:text-[#B8D6C7]">
                  {periodo === "atual" ? "Atual" : "Anterior"}
                  {datas && <span className="ml-1 font-normal text-zinc-500 dark:text-zinc-300">{formatAgendaDate(datas.inicio)} a {formatAgendaDate(datas.fim)}</span>}
                </p>
                <ExemploIndicador indicador={indicador} periodo={dados[periodo]} />
              </div>
            );
          })}
        </div>
      )}
      {indicador === "faturamento_total" && <p>Para saber quanto sobrou, ainda é preciso descontar custos, comissões e taxas.</p>}
      {indicador === "receita_servicos" && <p>Se a cliente fez um corte e comprou um shampoo, aqui entra apenas o valor do corte.</p>}
      {indicador === "receita_produtos" && <p>Se a cliente comprou o shampoo em março e pagou em abril, após o pagamento o valor entra em março.</p>}
      {indicador === "quantidade_total" && <p>Um corte e um shampoo vendidos no mesmo atendimento contam como uma operação quando a venda está vinculada.</p>}
      {indicador === "ticket_medio" && <p>Se a mesma cliente veio duas vezes, cada atendimento conta separadamente.</p>}
      {indicador === "taxa_conversao" && (
        <p><strong>Importante:</strong> os agendamentos futuros que fazem parte do período selecionado são considerados pendentes e podem reduzir a taxa de conversão.</p>
      )}
    </div>
  );
}

const REPORT_PAGE_SIZE = 50;
const splitRowsForPrint = (rows, firstPageSize = 27, followingPageSize = 42) => {
  if (!rows?.length) return [];
  const pages = [rows.slice(0, firstPageSize)];
  for (let index = firstPageSize; index < rows.length; index += followingPageSize) {
    pages.push(rows.slice(index, index + followingPageSize));
  }
  return pages;
};

const formatStockQuantity = (value) => Number(value || 0).toLocaleString("pt-BR", { maximumFractionDigits: 3 });

function documentoEntrada(valor) {
  const documento = valor?.trim() || "";
  if (/^\d{11}$/.test(documento)) return documento.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
  if (/^[A-Za-z0-9]{12}\d{2}$/.test(documento)) return documento.replace(/^(.{2})(.{3})(.{3})(.{4})(.{2})$/, "$1.$2.$3/$4-$5");
  return documento;
}

function ResumoEntradas({ notas }) {
  let itens = 0;
  const quantidades = new Map();
  let centavos = 0;
  for (const nota of notas) {
    centavos += Math.round(nota.valor_total * 100);
    for (const item of nota.itens) {
      itens++;
      const unidade = item.unidade_medida || "un";
      quantidades.set(unidade, (quantidades.get(unidade) || 0) + Math.round(item.quantidade * 1000));
    }
  }
  return (
    <dl className="grid grid-cols-2 md:grid-cols-4 rounded-xl border bg-white dark:bg-zinc-900 tabular-nums">
      {[
        ["Notas fiscais", notas.length],
        ["Itens", itens],
        ["Quantidade", Array.from(quantidades, ([unidade, valor]) =>
          `${formatStockQuantity(valor / 1000)} ${unidade}`).join(" · ") || "0"],
        ["Valor total", fmtBRL(centavos / 100)]
      ].map(([label, valor]) => (
        <div key={label} className="px-3 py-2">
          <dt className="text-xs text-zinc-500 dark:text-zinc-400">{label}</dt>
          <dd className="text-base font-bold [overflow-wrap:anywhere]">{valor}</dd>
        </div>
      ))}
    </dl>
  );
}

function DadosEntrada({ nota }) {
  const entrada = nota.data_entrada ? formatAgendaDate(nota.data_entrada) : "—";
  const mesmoDia = nota.criado_em && formatAgendaDate(nota.criado_em) === entrada;
  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-600 dark:text-zinc-300 tabular-nums">
      <span>Emissão da NF <b className="font-medium">{nota.data_emissao ? formatAgendaDate(nota.data_emissao) : "não informada"}</b></span>
      <span>Entrada <b className="font-medium">{mesmoDia ? formatAgendaDateTime(nota.criado_em) : entrada}</b></span>
      <span className="inline-flex items-center gap-1">
        Gerou conta a pagar
        <b className={`rounded px-1.5 py-0.5 font-semibold ${nota.gerou_conta_pagar
          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
          : "bg-zinc-200 text-zinc-700 dark:bg-zinc-700 dark:text-zinc-200"}`}>
          {nota.conta_pagar_texto}
        </b>
      </span>
      {nota.criado_em && !mesmoDia && <span>Registro {formatAgendaDateTime(nota.criado_em)}</span>}
      <span>Responsável · {nota.usuario_nome || "Sistema"}</span>
      <span>{nota.itens.length} {nota.itens.length === 1 ? "item" : "itens"}</span>
    </div>
  );
}

function NotasEntrada({ notas, todas, parcial }) {
  const [imprimindo, setImprimindo] = useState(false);
  useEffect(() => {
    const iniciar = () => flushSync(() => setImprimindo(true));
    const finalizar = () => setImprimindo(false);
    window.addEventListener("beforeprint", iniciar);
    window.addEventListener("afterprint", finalizar);
    return () => {
      window.removeEventListener("beforeprint", iniciar);
      window.removeEventListener("afterprint", finalizar);
    };
  }, []);
  if (!notas.length) return <p className="py-6 text-center text-sm">Nenhuma entrada encontrada. Confira o período, a NF e os demais filtros.</p>;
  return (
    <div className="notas-entrada space-y-3">
      {parcial && <p className="text-xs">Quantidades e valores consideram apenas os itens filtrados.</p>}
      {(imprimindo ? todas : notas).map(nota => (
        <article key={nota.id} className="rounded-xl border bg-white dark:bg-zinc-900 text-sm [overflow-wrap:anywhere]">
          <div className="rounded-t-xl bg-zinc-50 dark:bg-zinc-800/70 px-3 py-2">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h3 className="font-bold">NF {nota.numero_nota || "S/N"} · Série {nota.serie_nota || "—"}</h3>
              <span className="font-semibold">
                {nota.fornecedor_nome || "Fornecedor não informado"}
                {nota.fornecedor_cpf_cnpj && (
                  <span className="font-normal text-xs text-zinc-600 dark:text-zinc-300">
                    {" · "}{nota.fornecedor_cpf_cnpj.replace(/[^a-z0-9]/gi, "").length === 11 ? "CPF" : "CNPJ"} {nota.fornecedor_cpf_cnpj}
                  </span>
                )}
              </span>
              <strong className="ml-auto text-emerald-700 dark:text-emerald-400 tabular-nums">
                {parcial ? "Total filtrado" : "Total"} {fmtBRL(nota.valor_total)}
              </strong>
            </div>
            <DadosEntrada nota={nota} />
          </div>
          <table aria-label={`Itens da NF ${nota.numero_nota}`} className="w-full text-right tabular-nums">
            <thead className="text-xs text-zinc-600 dark:text-zinc-300">
              <tr><th className="text-left">Produto</th><th>Quantidade</th><th>Custo unitário</th><th>Subtotal</th></tr>
            </thead>
            <tbody>
              {nota.itens.map(it => (
                <tr key={it.id} className="border-t hover:bg-zinc-50 dark:hover:bg-zinc-800">
                  <td className="text-left font-medium">{it.produto_nome}</td>
                  <td data-label="Qtd.">{formatStockQuantity(it.quantidade)} {it.unidade_medida || "un"}</td>
                  <td data-label="Unitário">{fmtBRL(it.valor_custo)}</td>
                  <td data-label="Subtotal" className="font-semibold">{fmtBRL(it.subtotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {nota.observacoes && <p className="border-t px-3 py-1.5 text-xs whitespace-pre-wrap"><b>Observações</b> · {nota.observacoes}</p>}
        </article>
      ))}
    </div>
  );
}

const formatReportQuantidade = (qtd, item) => {
  const qty = Number(Number(qtd || 0).toFixed(3));
  const formattedQty = formatStockQuantity(qty);
  const qtyPerUnit = Number(item?.quantidade_por_embalagem || item?.quantidade_por_unidade || 0);
  if (qtyPerUnit > 0) {
    const eq = Number((qty / qtyPerUnit).toFixed(3));
    const formattedEq = formatStockQuantity(eq);
    return `${formattedEq} ${item?.unidade_medida || "un"} (${formattedQty} ${item?.unidade_medida_insumo || "un"})`;
  }
  return `${formattedQty} ${item?.unidade_medida || "un"}`;
};

const todayStr = getAgendaTodayDate;
const firstDayMonth = getAgendaMonthStart;
const nomeMes = (chave) => {
  const [ano, mes] = chave.split("-");
  return ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"][Number(mes) - 1] + "/" + ano;
};
const getDaysAgoStr = getAgendaDaysAgo;
const getStartOfWeekStr = getAgendaWeekStart;
const shiftDateByMonths = (value, months) => {
  const [year, month, day] = value.split("-").map(Number);
  const target = new Date(Date.UTC(year, month - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  return `${target.getUTCFullYear()}-${String(target.getUTCMonth() + 1).padStart(2, "0")}-${String(Math.min(day, lastDay)).padStart(2, "0")}`;
};

const FORMA_LABELS = {
  dinheiro: "Dinheiro", pix: "PIX",
  cartao_credito: "Cartão Crédito", cartao_debito: "Cartão Débito",
  vale: "Vale-alimentação", credito_cliente: "Crédito Cliente", geral: "Total geral"
};

const PresetButtons = ({ onPick }) => {
  const today = todayStr();
  const [currentYear, currentMonth] = today.slice(0, 7).split("-").map(Number);
  const previousMonth = new Date(Date.UTC(currentYear, currentMonth - 2, 1));
  const previousMonthStart = previousMonth.toISOString().slice(0, 10);
  const previousMonthEnd = new Date(Date.UTC(previousMonth.getUTCFullYear(), previousMonth.getUTCMonth() + 1, 0))
    .toISOString().slice(0, 10);
  const presets = [
    { l: "Hoje", from: todayStr(), to: todayStr() },
    { l: "Esta semana", from: getStartOfWeekStr(), to: todayStr() },
    { l: "Este mês", from: firstDayMonth(), to: todayStr() },
    { l: "Mês anterior", from: previousMonthStart, to: previousMonthEnd },
    { l: "Últimos 30 dias", from: getDaysAgoStr(30), to: todayStr() },
  ];
  return (
    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 w-full">
      {presets.map((p) => (
        <Button 
          key={p.l} 
          size="sm" 
          variant="outline" 
          className="h-8 text-[11px] sm:text-xs px-2.5 whitespace-nowrap shrink-0 border-zinc-200 dark:border-zinc-800 hover:bg-[#84A59D]/10 hover:text-[#3A4F4A] dark:hover:text-[#A8C3BC] transition-colors rounded-lg" 
          onClick={() => onPick(p.from, p.to)}
        >
          {p.l}
        </Button>
      ))}
    </div>
  );
};

const normalizeReportSearch = text => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

const usaProdutoEstoque = id => ["estoque_atual", "estoque_movimentacao", "estoque_consumo_insumos", "estoque_historico_ajustes", "estoque_perdas_quebras", "estoque_entradas", "estoque_variacao_preco"].includes(id);
const usaFornecedor = id => ["estoque_entradas", "estoque_variacao_preco"].includes(id);

export default function Relatorios() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const [tab, setTab] = useState("dre");
  const mensal = tab === "faturamento_mensal";
  const inicioPadrao = useState(firstDayMonth);
  const fimPadrao = useState(todayStr);
  const inicioMensal = useState(() => todayStr().slice(0, 4) + "-01-01");
  const fimMensal = useState(todayStr);
  const [meses, setMeses] = useState([]);
  const [from, alterarInicio] = mensal ? inicioMensal : inicioPadrao;
  const [to, alterarFim] = mensal ? fimMensal : fimPadrao;
  const setFrom = (valor) => { alterarInicio(valor); if (mensal) setMeses([]); };
  const setTo = (valor) => { alterarFim(valor); if (mensal) setMeses([]); };
  const opcoesMes = React.useMemo(() => mensal ? mesesDoPeriodo(from, to) : [], [mensal, from, to]);
  const [dre, setDre] = useState(null);
  const [caixa, setCaixa] = useState(null);
  const [produtos, setProdutos] = useState(null);
  const [servicos, setServicos] = useState(null);
  const [cartoes, setCartoes] = useState(null);
  const [cancelados, setCancelados] = useState(null);
  const [faturamentoDiario, setFaturamentoDiario] = useState(null);
  const linhasFaturamento = React.useMemo(() => {
    const dias = faturamentoDiario?.dias || [];
    return mensal ? agruparFaturamentoMensal(dias) : dias;
  }, [mensal, faturamentoDiario]);
  const [comparativoDesempenho, setComparativoDesempenho] = useState(null);
  const [comparativoAtualInicio, setComparativoAtualInicio] = useState(firstDayMonth);
  const [comparativoAtualFim, setComparativoAtualFim] = useState(todayStr);
  const [comparativoAnteriorInicio, setComparativoAnteriorInicio] = useState(() => shiftDateByMonths(firstDayMonth(), -1));
  const [comparativoAnteriorFim, setComparativoAnteriorFim] = useState(() => shiftDateByMonths(todayStr(), -1));
  const [comparativoTipo, setComparativoTipo] = useState("todos");
  const [comparativoColaborador, setComparativoColaborador] = useState("todos");
  const [comparativoDrilldown, setComparativoDrilldown] = useState({ tipo: "", id: "", label: "" });
  const [comparativoMetric, setComparativoMetric] = useState("faturamento");
  
  const [adquirentesList, setAdquirentesList] = useState([]);
  const [formasCartaoList, setFormasCartaoList] = useState([]);
  
  const getFormaLabel = (forma) => {
    if (FORMA_LABELS[forma]) return FORMA_LABELS[forma];
    const found = formasCartaoList.find(f => f.forma_pagamento === forma);
    if (found) return found.descricao;
    
    if (typeof forma === 'string') {
      if (forma.startsWith('debito_')) return 'Débito (Customizado)';
      if (forma.startsWith('credito_')) return 'Crédito (Customizado)';
    }
    return forma;
  };

  const getFilterPaymentOptions = () => {
    const baseOptions = Object.entries(FORMA_LABELS).filter(([k]) => k !== 'geral').map(([k, l]) => ({ v: k, l }));
    const customOptions = formasCartaoList.filter(f => f.adquirente_id !== null).map(f => ({ v: f.forma_pagamento, l: f.descricao }));
    return [...baseOptions, ...customOptions];
  };

  const [filterCartaoAdquirente, setFilterCartaoAdquirente] = useState("todos");
  const [filterCartaoTipo, setFilterCartaoTipo] = useState("todos");
  const [filterCartaoForma, setFilterCartaoForma] = useState("todos");
  
  // New navigation and generation states
  const [selectedReport, setSelectedReport] = useState(null);
  const [isGenerated, setIsGenerated] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(true);
  const [loadingReport, setLoadingReport] = useState(false);
  const [reportError, setReportError] = useState("");
  const reportRequest = React.useRef(null);
  const [filtersFailed, setFiltersFailed] = useState(false);
  const [filterAttempt, setFilterAttempt] = useState(0);
  const filterRequests = React.useRef(new Map());
  const [readyReport, setReadyReport] = useState(null);
  const loadingFilters = selectedReport && readyReport !== selectedReport;
  const [searchReportQuery, setSearchReportQuery] = useState("");
  const [generatedFilters, setGeneratedFilters] = useState(null);
  const [helpOpen, setHelpOpen] = useState(false);

  const [resultadoOperacional, setResultadoOperacional] = useState(null);
  const [filterOperacionalColab, setFilterOperacionalColab] = useState("todos");
  const [filterOperacionalCatServico, setFilterOperacionalCatServico] = useState("todos");
  const [filterOperacionalCatProduto, setFilterOperacionalCatProduto] = useState("todos");

  // Sorting for Operational Result Reports
  const [sortServicoField, setSortServicoField] = useState("faturamento");
  const [sortServicoDirection, setSortServicoDirection] = useState("desc");
  const [sortProdutoField, setSortProdutoField] = useState("faturamento");
  const [sortProdutoDirection, setSortProdutoDirection] = useState("desc");
  const [rentabilidadeProdutosPage, setRentabilidadeProdutosPage] = useState(1);
  const [sortVendaField, setSortVendaField] = useState("data");
  const [sortVendaDirection, setSortVendaDirection] = useState("desc");

  // Search queries for Operational Result Reports
  const [searchOperServico, setSearchOperServico] = useState("");
  const [searchOperProduto, setSearchOperProduto] = useState("");
  const [searchOperVenda, setSearchOperVenda] = useState("");

  const [dreDetailsOpen, setDreDetailsOpen] = useState(false);
  const [detailsForma, setDetailsForma] = useState(null);
  const [detailsSearchQuery, setDetailsSearchQuery] = useState("");
  
  // DRE specific filters
  const [filterDreCategory, setFilterDreCategory] = useState("todos");
  const [filterDreStatus, setFilterDreStatus] = useState("todos");

  // Drilldown states
  const [drilldownOpen, setDrilldownOpen] = useState(false);
  const [drilldownTitle, setDrilldownTitle] = useState("");
  const [drilldownData, setDrilldownData] = useState([]);
  const isCardDrilldown = drilldownTitle.includes("Taxas de Cartão");

  const getCaixaDetailsFiltered = () => (caixa?.pagamentos || [])
    .filter(p => {
      if (detailsForma === 'cartao_credito') return p.forma_pagamento === 'cartao_credito' || p.cartao_tipo === 'credito';
      if (detailsForma === 'cartao_debito') return p.forma_pagamento === 'cartao_debito' || p.cartao_tipo === 'debito';
      return p.forma_pagamento === detailsForma;
    })
    .filter(p => {
      if (!detailsSearchQuery) return true;
      const q = detailsSearchQuery.toLocaleLowerCase('pt-BR');
      const searchable = [
        p.numero, p.cliente, p.itens, p.profissional, p.usuario_recebimento,
        p.tipo === 'servico' ? 'serviço servico' : p.tipo === 'venda' ? 'venda produto' : 'outro',
        p.status_operacao === 'concluido' ? 'concluido concluído' : p.status_operacao === 'pago' ? 'pago concluido concluído' : p.status_operacao
      ].filter(Boolean).join(' ').toLocaleLowerCase('pt-BR');
      return searchable.includes(q);
    });

  // Rentabilidade individual detail states
  const [rentabilidadeDetailOpen, setRentabilidadeDetailOpen] = useState(false);
  const [selectedDetailItem, setSelectedDetailItem] = useState(null);
  const [detailType, setDetailType] = useState(""); // 'servico' | 'produto'
  const [detailLaunches, setDetailLaunches] = useState([]);

  const handleShowRentabilidadeDetail = (item, type) => {
    setSelectedDetailItem(item);
    setDetailType(type);
    const name = type === 'servico' ? item.servico_nome : item.produto_nome;
    const launches = type === 'servico'
      ? (resultadoOperacional?.detalhes_servicos || []).filter(s => s.servico_nome === name)
      : (resultadoOperacional?.detalhes_produtos || []).filter(p => p.produto_nome === name);
    setDetailLaunches(launches);
    setRentabilidadeDetailOpen(true);
  };

  // Consumo individual detail states
  const [consumoDetailOpen, setConsumoDetailOpen] = useState(false);
  const [selectedConsumoItem, setSelectedConsumoItem] = useState(null);

  const handleShowConsumoDetail = (item) => {
    setSelectedConsumoItem(item);
    setConsumoDetailOpen(true);
  };

  const handleDrilldown = (title, data) => {
    setDrilldownTitle(title);
    setDrilldownData(data || []);
    setDrilldownOpen(true);
  };
  
  // Estados para filtros
  const [colaboradores, setColaboradores] = useState([]);
  const [colaboradorId, setColaboradorId] = useState("todos"); // Usado no Caixa
  const [opcoesEntrada, setOpcoesEntrada] = useState({ produtos: [], categorias: [] });
  const [categoriasGerais, setCategoriesList] = useState([]);
  const categoriesList = tab === "estoque_entradas" ? opcoesEntrada.categorias : categoriasGerais;

  const [produtosGerais, setProdutosList] = useState([]);
  const produtosList = tab === "estoque_entradas" ? opcoesEntrada.produtos : produtosGerais;
  const [servicosList, setServicosList] = useState([]);
  const [clientesList, setClientesList] = useState([]);
  const [empresa, setEmpresa] = useState(null);
  
  // Filtros específicos de Vendas de Produtos
  const [filterColaborador, setFilterColaborador] = useState("todos");
  const [filterProduto, setFilterProduto] = useState("todos");
  const [filterCategoria, setFilterCategoria] = useState("todos");
  const [filterFormaPagamento, setFilterFormaPagamento] = useState("todos");
  const [filterCliente, setFilterCliente] = useState("todos");
  const [filterStatus, setFilterStatus] = useState("todos");

  // Filtros específicos de Serviços
  const [filterColaboradorServico, setFilterColaboradorServico] = useState("todos");
  const [filterServico, setFilterServico] = useState("todos");
  const [filterFormaPagamentoServico, setFilterFormaPagamentoServico] = useState("todos");
  const [filterClienteServico, setFilterClienteServico] = useState("todos");
  const [filterStatusServico, setFilterStatusServico] = useState("todos");
  const [filterClienteCancelados, setFilterClienteCancelados] = useState("todos");
  const [filterCaixaRecebedor, setFilterCaixaRecebedor] = useState("todos");
  const [filterCaixaForma, setFilterCaixaForma] = useState("todos");
  const [filterCaixaOrigem, setFilterCaixaOrigem] = useState("todos");
  const [filterCaixaCliente, setFilterCaixaCliente] = useState("todos");
  const [filterCaixaStatus, setFilterCaixaStatus] = useState("todos");

  // Busca e Ordenação
  const [searchQuery, setSearchQuery] = useState("");
  const [sortField, setSortField] = useState("data_venda");
  const [sortDirection, setSortDirection] = useState("desc");
  const [produtosPage, setProdutosPage] = useState(1);

  // Busca e Ordenação de Serviços
  const [searchQueryServico, setSearchQueryServico] = useState("");
  const [sortFieldServico, setSortFieldServico] = useState("data_hora");
  const [sortDirectionServico, setSortDirectionServico] = useState("desc");

  // Estoque specific states
  const [estoqueReportData, setEstoqueReportData] = useState(null);
  const selecaoCategorias = useState([]);
  const selecaoEntrada = useState([]);
  const [filterEstoqueCategorias, setFilterEstoqueCategorias] = tab === "estoque_entradas" ? selecaoEntrada : selecaoCategorias;
  const [filterEstoqueProduto, setFilterEstoqueProduto] = useState("todos");
  const [fornecedoresList, setFornecedoresList] = useState([]);
  const [numeroNotaEntrada, setNumeroNotaEntrada] = useState("");
  const [filterFornecedorEntradas, setFilterFornecedorEntradas] = useState("todos");
  const [filterApenasVariacao, setFilterApenasVariacao] = useState(false);
  const [searchEstoqueQuery, setSearchEstoqueQuery] = useState("");
  const [sortEstoqueField, setSortEstoqueField] = useState("");
  const [sortEstoqueDirection, setSortEstoqueDirection] = useState("asc");
  const [estoquePage, setEstoquePage] = useState(1);

  useEffect(() => {
    const requestedTab = searchParams.get("tab");
    const tabParam = requestedTab === "estoque_entrada" ? "estoque_entradas" : requestedTab;
    if (tabParam) {
      const found = REPORTS_LIST.find(r => r.id === tabParam);
      if (found && canViewReport(user, tabParam)) {
        setSelectedReport(tabParam);
        setTab(tabParam);
      }
    }
    if (tabParam && !canViewReport(user, tabParam)) setSelectedReport(null);
  }, [searchParams, user]);

  useEffect(() => {
    setFiltersFailed(false);
    setLoadingReport(false);
    setReportError("");
    setIsGenerated(false);
    if (!selectedReport) {
      setReadyReport(null);
      return;
    }
    let active = true;
    const requests = [];
    // Compartilha consultas em andamento e cadastros já carregados nesta página.
    const load = (path, apply) => {
      const cache = filterRequests.current;
      if (!cache.has(path)) {
        cache.set(path, http.get(path, { timeout: 30000 }).then(({ data }) => {
          if (path === "/relatorios/estoque/entradas/filtros") {
            if (!Array.isArray(data?.produtos) || !Array.isArray(data?.categorias)) throw new Error("Filtros de entrada inválidos");
          } else if (path !== "/configuracoes/empresa" && !Array.isArray(data)) throw new Error("Resposta de filtro inválida");
          apply(data);
        }).catch(error => {
          cache.delete(path);
          if (error.response?.status === 403) return;
          throw error;
        }));
      }
      requests.push(cache.get(path));
    };
    const needs = (...ids) => ids.includes(selectedReport);
    const operational = needs("resultado_consolidado", "rentabilidade_servicos", "rentabilidade_produtos", "analitico_vendas");
    const stock = selectedReport.startsWith("estoque_");
    load("/configuracoes/empresa", setEmpresa);
    if (operational || needs("caixa", "produtos", "servicos", "comparativo_desempenho")) load("/colaboradores", setColaboradores);
    if (needs("caixa", "produtos", "servicos", "agendamentos_cancelados")) load("/clientes", setClientesList);
    if (needs("caixa", "produtos", "servicos", "cartoes")) load("/configuracoes/taxas-cartao", setFormasCartaoList);
    if (needs("cartoes")) load("/adquirentes", setAdquirentesList);
    if (needs("servicos")) load("/servicos", setServicosList);
    if (needs("estoque_entradas")) {
      load("/relatorios/estoque/entradas/filtros", data => {
        setOpcoesEntrada(data);
        setFilterEstoqueCategorias(data.categorias.map(c => c.id));
      });
    } else if (operational || needs("produtos") || usaProdutoEstoque(selectedReport)) load("/produtos", setProdutosList);
    if (usaFornecedor(selectedReport)) load("/fornecedores/opcoes", setFornecedoresList);
    if (!needs("estoque_entradas") && (operational || stock || needs("dre"))) load("/categorias", rows => {
      setCategoriesList(rows);
      setFilterEstoqueCategorias(rows.map(c => c.id));
    });
    Promise.allSettled(requests).then(results => {
      if (!active) return;
      if (results.some(r => r.status === "rejected")) {
        setFiltersFailed(true);
        return;
      }
      setReadyReport(selectedReport);
    });
    return () => {
      active = false;
      reportRequest.current?.abort();
    };
  }, [selectedReport, filterAttempt]);

  // Reinicia o filtro de data para o padrão ao acessar qualquer relatório, mantendo Faturamento Mensal por ano/meses.
  useEffect(() => {
    if (!selectedReport) return;
    const start = firstDayMonth();
    const end = todayStr();
    if (selectedReport === "faturamento_mensal") {
      inicioMensal[1](end.slice(0, 4) + "-01-01");
      fimMensal[1](end);
      setMeses([]);
      return;
    }
    inicioPadrao[1](start);
    fimPadrao[1](end);
    setComparativoAtualInicio(start);
    setComparativoAtualFim(end);
    setComparativoAnteriorInicio(shiftDateByMonths(start, -1));
    setComparativoAnteriorFim(shiftDateByMonths(end, -1));
  }, [selectedReport]);

  // Somente a consulta mais recente pode atualizar os dados e o indicador de carga.
  const requestReport = async (path, params, onSuccess, onFailure) => {
    reportRequest.current?.abort();
    const controller = new AbortController();
    reportRequest.current = controller;
    const { signal } = controller;
    setLoadingReport(true);
    setReportError("");
    try {
      const response = await http.get(path, { params, signal });
      if (!signal.aborted) onSuccess(response);
    } catch (error) {
      if (!signal.aborted) onFailure(error);
    } finally {
      if (!signal.aborted) setLoadingReport(false);
    }
  };

  const reload = (options = {}) => {
    // --- Permission pre-check (before the spinner is shown) ---
    if (!canViewReport(user, tab)) return;
    const params = { data_inicio: from, data_fim: to };
    const nextProdutosPage = options.produtosPage || produtosPage;
    const nextProdutoSearch = options.produtoSearch ?? searchQuery;
    const nextProdutoSortField = options.produtoSortField || sortField;
    const nextProdutoSortDirection = options.produtoSortDirection || sortDirection;


    if (tab === "dre") {
      const dreParams = {
        data_inicio: from,
        data_fim: to,
        categoria: filterDreCategory,
        status: filterDreStatus
      };
      requestReport("/relatorios/dre", dreParams, (r) => setDre(r.data), (err) => {
          setReportError("Não foi possível carregar o relatório. Tente novamente.");
          console.error("DRE error:", err);
          if (err.response?.status === 403) {
            toast.error("Acesso negado: Você não tem permissão para visualizar o relatório DRE.");
          } else {
            toast.error("Erro ao carregar o relatório DRE.");
          }
          setDre({
            receita_servicos: 0,
            receita_vendas_diretas: 0,
            outras_receitas: 0,
            receita_bruta: 0,
            custo_produtos: 0,
            lucro_bruto: 0,
            despesas: { fixas: 0, variaveis: 0 },
            taxas_cartao: { credito: 0, debito: 0, total: 0 },
            despesas_operacionais: 0,
            lucro_liquido: 0,
            total_atendimentos: 0,
            total_vendas_diretas: 0,
            detalhes: { agendamentos: [], vendas: [], outras_receitas: [], despesas: [] }
          });
        });
    }
    if (tab === "caixa") {
      const caixaParams = {
        ...params,
        colaborador_id: colaboradorId,
        recebido_por_id: filterCaixaRecebedor,
        forma_pagamento: filterCaixaForma,
        origem: filterCaixaOrigem,
        cliente_id: filterCaixaCliente,
        status: filterCaixaStatus
      };
      requestReport("/relatorios/caixa", caixaParams, (r) => setCaixa(r.data), (err) => {
          setReportError("Não foi possível carregar o relatório. Tente novamente.");
          console.error("Caixa error:", err);
          if (err.response?.status === 403) {
            toast.error("Acesso negado: Você não tem permissão para visualizar o relatório de caixa.");
          } else {
            toast.error("Erro ao carregar o relatório de caixa.");
          }
          setCaixa({
            pagamentos: [],
            total: 0,
            total_pagamentos: 0,
            totais: {
              bruto: 0,
              troco: 0,
              geral: 0,
              dinheiro: 0,
              pix: 0,
              cartao_credito: 0,
              cartao_debito: 0,
              vale: 0,
              credito_cliente: 0
            }
          });
        });
    }
    if (tab === "cartoes") {
      const cartoesParams = {
        data_inicio: from,
        data_fim: to,
        adquirente_id: filterCartaoAdquirente,
        cartao_tipo: filterCartaoTipo,
        forma_pagamento: filterCartaoForma
      };
      requestReport("/relatorios/cartoes", cartoesParams, (r) => setCartoes(r.data), (err) => {
          setReportError("Não foi possível carregar o relatório. Tente novamente.");
          console.error("Cartoes error:", err);
          if (err.response?.status === 403) {
            toast.error("Acesso negado: Você não tem permissão para visualizar o relatório de cartões.");
          } else {
            toast.error("Erro ao carregar o relatório de cartões.");
          }
          setCartoes({ transacoes: [], totais: { bruto: 0, taxa: 0, liquido: 0 }, por_adquirente: [] });
        });
    }
    if (tab === "produtos") {
      const prodParams = {
        ...params,
        colaborador_id: filterColaborador,
        produto_id: filterProduto,
        categoria: filterCategoria,
        forma_pagamento: filterFormaPagamento,
        cliente_id: filterCliente,
        status: filterStatus,
        page: nextProdutosPage,
        limit: REPORT_PAGE_SIZE,
        search: nextProdutoSearch,
        sort_field: nextProdutoSortField,
        sort_direction: nextProdutoSortDirection
      };
      requestReport("/relatorios/produtos", prodParams, (r) => setProdutos(r.data), (err) => {
          setReportError("Não foi possível carregar o relatório. Tente novamente.");
          console.error("Produtos error:", err);
          if (err.response?.status === 403) {
            toast.error("Acesso negado: Você não tem permissão para visualizar o relatório de produtos.");
          } else {
            toast.error("Erro ao carregar o relatório de produtos.");
          }
          setProdutos([]);
        });
    }
    if (tab === "servicos") {
      const servParams = {
        ...params,
        colaborador_id: filterColaboradorServico,
        servico_id: filterServico,
        forma_pagamento: filterFormaPagamentoServico,
        cliente_id: filterClienteServico,
        status: filterStatusServico
      };
      requestReport("/relatorios/servicos", servParams, (r) => setServicos(r.data), (err) => {
          setReportError("Não foi possível carregar o relatório. Tente novamente.");
          console.error("Servicos error:", err);
          if (err.response?.status === 403) {
            toast.error("Acesso negado: Você não tem permissão para visualizar o relatório de serviços.");
          } else {
            toast.error("Erro ao carregar o relatório de serviços.");
          }
          setServicos([]);
        });
    }
    if (tab === "agendamentos_cancelados") {
      const cancelParams = {
        data_inicio: from,
        data_fim: to,
        cliente_id: filterClienteCancelados
      };
      requestReport("/relatorios/agendamentos-cancelados", cancelParams, (r) => setCancelados(r.data), (err) => {
          setReportError("Não foi possível carregar o relatório. Tente novamente.");
          console.error("Cancelados error:", err);
          if (err.response?.status === 403) {
            toast.error("Acesso negado: Você não tem permissão para visualizar o relatório de agendamentos cancelados.");
          } else {
            toast.error("Erro ao carregar o relatório de agendamentos cancelados.");
          }
          setCancelados([]);
        });
    }
    if (tab === "faturamento_diario" || mensal) {
      requestReport(mensal ? "/relatorios/faturamento-mensal" : "/relatorios/faturamento-diario", params, (r) => setFaturamentoDiario(mensal ? filtrarFaturamento({ dias: r.data.meses, totais: r.data.totais }, meses) : r.data), (err) => {
          setReportError("Não foi possível carregar o relatório. Tente novamente.");
          console.error("Erro no faturamento:", err);
          if (err.response?.status === 403) toast.error("Acesso negado: Você não tem permissão para visualizar o relatório de faturamento.");
          else toast.error("Erro ao carregar o relatório de faturamento.");
          setFaturamentoDiario({ dias: [], totais: { frequencia: 0, valor_servicos: 0, valor_produtos: 0, total: 0, media: 0 } });
        });
    }
    if (tab === "comparativo_desempenho") {
      const compareParams = {
        atual_inicio: comparativoAtualInicio,
        atual_fim: comparativoAtualFim,
        anterior_inicio: comparativoAnteriorInicio,
        anterior_fim: comparativoAnteriorFim,
        tipo: comparativoTipo,
        colaborador_id: comparativoColaborador,
        drilldown_tipo: comparativoDrilldown.tipo || undefined,
        drilldown_id: comparativoDrilldown.id || undefined
      };
      requestReport("/relatorios/comparativo-desempenho", compareParams, (r) => setComparativoDesempenho(r.data), (err) => {
          setReportError("Não foi possível carregar o comparativo. Tente novamente.");
          console.error("Comparativo de desempenho error:", err);
          if (err.response?.status === 403) toast.error("Acesso negado: Você não tem permissão para visualizar o comparativo de desempenho.");
          else toast.error("Erro ao carregar o comparativo de desempenho.");
          setComparativoDesempenho(null);
        });
    }
    if (["resultado_consolidado", "rentabilidade_servicos", "rentabilidade_produtos", "analitico_vendas"].includes(tab)) {
      const operParams = {
        data_inicio: from,
        data_fim: to,
        colaborador_id: filterOperacionalColab,
        categoria_servico: filterOperacionalCatServico,
        categoria_produto: filterOperacionalCatProduto
      };
      requestReport("/relatorios/" + tab.replaceAll("_", "-"), operParams, (r) => setResultadoOperacional(r.data), (err) => {
          setReportError("Não foi possível carregar o relatório. Tente novamente.");
          console.error("Resultado Operacional error:", err);
          if (err.response?.status === 403) {
            toast.error("Acesso negado: Você não tem permissão para visualizar este relatório operacional.");
          } else {
            toast.error("Erro ao carregar o relatório de resultado operacional.");
          }
          setResultadoOperacional({
            consolidado: { receita_servicos: 0, receita_produtos: 0, receita_total: 0, cmv: 0, comissoes: 0, taxas: 0, resultado_operacional: 0, margem_operacional: 0 },
            servicos: [],
            produtos: [],
            vendas: []
          });
        });
    }
    if (tab && tab.startsWith("estoque")) {
      const todasCategorias = filterEstoqueCategorias.length === categoriesList.length;
      const catsParam = tab === "estoque_entradas" && todasCategorias ? undefined : filterEstoqueCategorias.join(",");
      const prodId = !usaProdutoEstoque(tab) || filterEstoqueProduto === "todos" ? undefined : filterEstoqueProduto;

      let endpoint = "";
      if (tab === "estoque_atual") endpoint = "/relatorios/estoque";
      else if (tab === "estoque_movimentacao") endpoint = "/relatorios/estoque/movimentacao";
      else if (tab === "estoque_abaixo_minimo") endpoint = "/relatorios/estoque/abaixo-minimo";
      else if (tab === "estoque_sem_estoque") endpoint = "/relatorios/estoque/sem-estoque";
      else if (tab === "estoque_valorizacao") endpoint = "/relatorios/estoque/valorizacao";
      else if (tab === "estoque_consumo_insumos") endpoint = "/relatorios/estoque/consumo-insumos";
      else if (tab === "estoque_mais_movimentados") endpoint = "/relatorios/estoque/mais-movimentados";
      else if (tab === "estoque_sem_movimentacao") endpoint = "/relatorios/estoque/sem-movimentacao";
      else if (tab === "estoque_historico_ajustes") endpoint = "/relatorios/estoque/historico-ajustes";
      else if (tab === "estoque_inventario") endpoint = "/relatorios/estoque/inventario";
      else if (tab === "estoque_perdas_quebras") endpoint = "/relatorios/estoque/perdas-quebras";
      else if (tab === "estoque_entradas") endpoint = "/relatorios/estoque/entradas";
      else if (tab === "estoque_variacao_preco") endpoint = "/relatorios/estoque/variacao-preco";

      const queryParams = {
        data_inicio: from,
        data_fim: to,
        categorias: catsParam,
        produto_id: prodId,
        numero_nota: tab === "estoque_entradas" ? numeroNotaEntrada.trim() || undefined : undefined,
        fornecedor_id: !usaFornecedor(tab) || filterFornecedorEntradas === "todos" ? undefined : filterFornecedorEntradas,
        apenas_com_variacao: tab === "estoque_variacao_preco" ? filterApenasVariacao : undefined
      };

      requestReport(endpoint, queryParams, (r) => setEstoqueReportData(r.data), (err) => {
          setReportError("Não foi possível carregar o relatório. Tente novamente.");
          console.error(`Error loading ${tab}:`, err);
          if (err.response?.status === 403) {
            toast.error("Acesso negado: Você não tem permissão para visualizar este relatório de estoque.");
          } else {
            toast.error("Erro ao carregar o relatório de estoque.");
          }
          setEstoqueReportData(null);
        });
    }


  };

  // Automatic reload is disabled. Users click "Gerar Consulta" to run reload() manually.

  const SortHeader = ({ label, field, currentField, direction, onSort }) => {
    const active = field === currentField;
    return (
      <button 
        type="button" 
        onClick={() => onSort(field)}
        className="report-sort-header inline-flex items-center gap-1 hover:text-[#3A4F4A] transition-colors font-semibold"
      >
        <span>{label}</span>
        <ArrowUpDown className={`w-3.5 h-3.5 ${active ? 'text-[#84A59D]' : 'text-zinc-300'}`} />
      </button>
    );
  };

  const handleExport = (format, title, headers, keys, rows, periodLabel = null) => {
    const exportPeriodLabel = periodLabel || `${from} a ${to}`;
    const exportDateSuffix = periodLabel ? periodLabel.replace(/[^0-9A-Za-z_-]+/g, "_") : `${from}_to_${to}`;
    if (format === 'csv') {
      const csvHeaders = headers.join(";");
      const csvRows = rows.map(row => 
        keys.map(key => {
          let val = row[key];
          if (typeof val === 'number') {
            return String(val).replace('.', ',');
          }
          if (typeof val === 'string') {
            return `"${val.replace(/"/g, '""')}"`;
          }
          return val === null || val === undefined ? '' : String(val);
        }).join(";")
      );
      
      const content = [csvHeaders, ...csvRows].join("\r\n");
      const blob = new Blob(["\uFEFF" + content], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", `${title}_${exportDateSuffix}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } else if (format === 'xlsx') {
      let html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">`;
      html += `<head><meta charset="utf-8" /><style>table { border-collapse: collapse; } th { background-color: #f4f4f5; font-weight: bold; border: 1px solid #d4d4d8; } td { border: 1px solid #e4e4e7; }</style></head><body>`;
      html += `<h2>${title}</h2>`;
      html += `<p>Período: ${exportPeriodLabel}</p>`;
      html += `<table><thead><tr>`;
      headers.forEach(h => {
        html += `<th>${h}</th>`;
      });
      html += `</tr></thead><tbody>`;
      rows.forEach(row => {
        html += `<tr>`;
        keys.forEach(key => {
          let val = row[key];
          if (typeof val === 'number') {
            html += `<td style="mso-number-format:'\\#\\,\\#\\#0\\.00';">${val}</td>`;
          } else {
            html += `<td>${val === null || val === undefined ? '' : val}</td>`;
          }
        });
        html += `</tr>`;
      });
      html += `</tbody></table></body></html>`;
      const blob = new Blob([html], { type: 'application/vnd.ms-excel;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", `${title}_${exportDateSuffix}.xls`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  };

  const applyComparativoFilter = (drilldown) => {
    setComparativoDrilldown(drilldown);
    setGeneratedFilters((previous) => previous ? {
      ...previous,
      comparativoDrilldown: drilldown,
      comparativoTipo,
      comparativoColaborador
    } : previous);
    setIsGenerated(true);
    requestReport("/relatorios/comparativo-desempenho", {
      atual_inicio: comparativoAtualInicio,
      atual_fim: comparativoAtualFim,
      anterior_inicio: comparativoAnteriorInicio,
      anterior_fim: comparativoAnteriorFim,
      tipo: comparativoTipo,
      colaborador_id: comparativoColaborador,
      drilldown_tipo: drilldown.tipo || undefined,
      drilldown_id: drilldown.id || undefined
    }, (response) => setComparativoDesempenho(response.data), (error) => {
        console.error("Comparativo de desempenho drill-down error:", error);
        setComparativoDesempenho(null);
        setReportError("Não foi possível aplicar este filtro ao comparativo.");
        toast.error("Erro ao atualizar o comparativo de desempenho.");
      });
  };

  const renderComparativoReport = () => {
    const data = comparativoDesempenho;
    if (!data) return <div className="rounded-xl border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900">Nenhum dado disponível para os períodos selecionados.</div>;

    const prev = data.anterior || {};
    const current = data.atual || {};
    const pctLabel = (metric) => {
      if (metric.anterior === 0 && metric.atual > 0) return "+100%";
      const value = Number(metric.variacao || 0);
      return `${value > 0 ? "+" : ""}${value.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
    };
    const changeClass = (value) => value >= 0
      ? "text-emerald-700 bg-emerald-50 dark:text-emerald-400 dark:bg-emerald-950/40"
      : "text-rose-700 bg-rose-50 dark:text-rose-400 dark:bg-rose-950/40";
    const kpis = [
      { key: "faturamento_total", label: "Faturamento Total", icon: Banknote, money: true },
      { key: "receita_servicos", label: "Receita de Serviços", icon: Scissors, money: true },
      { key: "receita_produtos", label: "Receita de Produtos", icon: Package, money: true },
      { key: "quantidade_total", label: "Atendimentos / Vendas", icon: ClipboardList, money: false },
      { key: "ticket_medio", label: "Ticket Médio", icon: TrendingUp, money: true },
      { key: "taxa_conversao", label: "Taxa de Conversão", icon: Percent, money: false, suffix: "%" }
    ];
    const dateRangeLabel = (range) => `${formatAgendaDate(range?.inicio)} a ${formatAgendaDate(range?.fim)}`;
    const metricKey = comparativoMetric === "quantidade" ? "quantidade" : "faturamento";
    const metricLabel = comparativoMetric === "quantidade" ? "Quantidade" : "Faturamento";
    const currentMix = [
      { name: "Serviços", tipo: "servicos", valor: Number(current.receita_servicos || 0) },
      { name: "Produtos", tipo: "produtos", valor: Number(current.receita_produtos || 0) }
    ].filter(item => item.valor > 0);
    const topServices = (data.itens || []).filter(row => row.entidade_tipo === "servico").sort((a, b) => b[`${metricKey}_atual`] - a[`${metricKey}_atual`]).slice(0, 10);
    const topProducts = (data.itens || []).filter(row => row.entidade_tipo === "produto").sort((a, b) => b[`${metricKey}_atual`] - a[`${metricKey}_atual`]).slice(0, 10);
    const topCategories = (data.categorias || []).sort((a, b) => b.faturamento_atual - a.faturamento_atual).slice(0, 10);
    const topTeam = (data.equipe || []).sort((a, b) => b.faturamento_atual - a.faturamento_atual).slice(0, 10);
    const formatMetric = (value) => comparativoMetric === "quantidade"
      ? Number(value || 0).toLocaleString("pt-BR", { maximumFractionDigits: 3 })
      : fmtBRL(value);
    const rankingChart = (title, type, rows) => (
      <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-5">
        <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
          <div><h3 className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">{title}</h3><p className="mt-1 text-[11px] text-zinc-500">{comparativoMetric === "quantidade" ? "Mais serviços realizados ou unidades vendidas no período atual" : "Maiores valores faturados em reais no período atual"}</p></div>
          <span className="rounded-full bg-[#EAF0EE] px-2.5 py-1 text-[10px] font-semibold text-[#49675B] dark:bg-zinc-800 dark:text-[#B8D6C7]">Clique em uma barra para detalhar</span>
        </div>
        {rows.length ? (
          <div className="h-[250px] w-full sm:h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 18, bottom: 4, left: 8 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e4e4e7" />
                <XAxis type="number" tick={{ fontSize: 10 }} tickFormatter={comparativoMetric === "faturamento" ? (value) => `R$${Number(value).toLocaleString("pt-BR")}` : undefined} />
                <YAxis type="category" dataKey="nome" width={118} tick={{ fontSize: 10 }} />
                <ChartTooltip formatter={(value) => [formatMetric(value), metricLabel]} />
                <Bar dataKey={`${metricKey}_atual`} fill={type === "servico" ? "#84A59D" : "#D5A866"} radius={[0, 5, 5, 0]} cursor="pointer" onClick={(entry) => { const row = entry?.payload || entry; if (row?.entidade_id) applyComparativoFilter({ tipo: type, id: row.entidade_id, label: row.nome }); }} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : <p className="flex h-[250px] items-center justify-center text-xs text-zinc-400 sm:h-[300px]">Sem dados neste período.</p>}
      </section>
    );
    const exportRows = (data.itens || []).map(row => ({
      tipo: row.tipo,
      nome: row.nome,
      quantidade_anterior: row.quantidade_anterior,
      quantidade_atual: row.quantidade_atual,
      variacao_quantidade: row.variacao_quantidade,
      faturamento_anterior: row.faturamento_anterior,
      faturamento_atual: row.faturamento_atual,
      diferenca: row.diferenca,
      variacao_faturamento: row.variacao_faturamento,
      participacao_anterior: row.participacao_anterior,
      participacao_atual: row.participacao_atual
    }));
    const selectedStaff = colaboradores.find(person => String(person.id) === String(comparativoColaborador));
    const exportFilters = [
      ["Tipo", comparativoTipo === "servicos" ? "Apenas serviços" : comparativoTipo === "produtos" ? "Apenas produtos" : "Todos"],
      ["Profissional/Vendedor", selectedStaff?.nome || "Todos"],
      ["Detalhamento", comparativoDrilldown.label || "Visão geral"]
    ];
    const exportVariation = (currentValue, previousValue) => previousValue === 0
      ? (currentValue > 0 ? "Novo" : "0%")
      : `${currentValue > previousValue ? "+" : ""}${(((currentValue - previousValue) / previousValue) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`;
    const exportTeamRows = (data.equipe || []).map(row => ({
      nome: row.nome,
      servicos_anterior: row.receita_servicos_anterior,
      servicos_atual: row.receita_servicos_atual,
      produtos_anterior: row.receita_produtos_anterior,
      produtos_atual: row.receita_produtos_atual,
      total_anterior: row.faturamento_anterior,
      total_atual: row.faturamento_atual,
      diferenca: Number(row.faturamento_atual || 0) - Number(row.faturamento_anterior || 0)
    }));
    const exportCategoryRows = (data.categorias || []).map(row => ({
      tipo: row.tipo,
      categoria: row.categoria,
      quantidade_anterior: row.quantidade_anterior,
      quantidade_atual: row.quantidade_atual,
      faturamento_anterior: row.faturamento_anterior,
      faturamento_atual: row.faturamento_atual,
      diferenca: Number(row.faturamento_atual || 0) - Number(row.faturamento_anterior || 0)
    }));
    const exportRankingRows = [
      ...topServices.map((row, index) => ({ ...row, posicao: index + 1, tipo: "Serviço" })),
      ...topProducts.map((row, index) => ({ ...row, posicao: index + 1, tipo: "Produto" }))
    ].map(row => ({
      posicao: row.posicao,
      tipo: row.tipo,
      nome: row.nome,
      quantidade_atual: row.quantidade_atual,
      faturamento_atual: row.faturamento_atual
    }));
    const exportComparativoExcel = () => {
      const xmlEscape = value => String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
      const cell = (value, style = "") => ({ value, style });
      const excelCell = item => {
        const value = item?.value ?? item ?? "";
        const style = item?.style ? ` ss:StyleID="${item.style}"` : "";
        if (typeof value === "number" && Number.isFinite(value)) return `<Cell${style}><Data ss:Type="Number">${value}</Data></Cell>`;
        return `<Cell${style}><Data ss:Type="String">${xmlEscape(value)}</Data></Cell>`;
      };
      const row = (...cells) => cells.map(excelCell);
      const header = labels => row(...labels.map(label => cell(label, "Header")));
      const makeSheet = (name, rows) => `<Worksheet ss:Name="${xmlEscape(name)}"><Table>${rows.map(cells => `<Row>${cells.join("")}</Row>`).join("")}</Table><WorksheetOptions xmlns="urn:schemas-microsoft-com:office:excel"><PageSetup><Layout x:Orientation="Landscape"/></PageSetup><Print><FitWidth>1</FitWidth><FitHeight>0</FitHeight></Print></WorksheetOptions></Worksheet>`;
      const summaryRows = [
        row(cell("Comparativo de Desempenho", "Title")),
        row(cell(`Período atual: ${dateRangeLabel(data.periodos?.atual)}`, "Subtitle")),
        row(cell(`Período anterior: ${dateRangeLabel(data.periodos?.anterior)}`, "Subtitle")),
        ...exportFilters.map(([label, value]) => row(cell(label, "Header"), cell(value))),
        row(),
        header(["Indicador", "Anterior", "Atual", "Diferença", "Variação"]),
        ...kpis.map(metric => {
          const values = data.resumo?.[metric.key] || { anterior: 0, atual: 0, diferenca: 0, variacao: 0 };
          const numericStyle = metric.money ? "Currency" : "Number";
          const variationValue = values.anterior === 0 && values.atual > 0 ? "Novo" : Number(values.variacao || 0) / 100;
          return row(cell(metric.label), cell(Number(values.anterior || 0), numericStyle), cell(Number(values.atual || 0), numericStyle), cell(Number(values.diferenca || 0), numericStyle), cell(metric.suffix === "%" ? `${Number(values.variacao || 0).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%` : variationValue, metric.suffix === "%" || typeof variationValue === "string" ? "" : "Percent"));
        }),
        row(),
        row(cell("Critério: atendimentos concluídos pela data do atendimento; produtos pagos pela data da venda.")),
        row(cell(data.observacao_conversao || ""))
      ];
      const detailsRows = [header(["Tipo", "Serviço/Produto", "Qtd. anterior", "Qtd. atual", "Variação qtd.", "Valor anterior (R$)", "Valor atual (R$)", "Diferença (R$)", "Variação valor", "Participação anterior", "Participação atual"]), ...exportRows.map(item => row(
        cell(item.tipo), cell(item.nome), cell(Number(item.quantidade_anterior || 0), "Number"), cell(Number(item.quantidade_atual || 0), "Number"),
        cell(item.quantidade_anterior === 0 && item.quantidade_atual > 0 ? "Novo" : Number(item.variacao_quantidade || 0) / 100, item.quantidade_anterior === 0 && item.quantidade_atual > 0 ? "" : "Percent"),
        cell(Number(item.faturamento_anterior || 0), "Currency"), cell(Number(item.faturamento_atual || 0), "Currency"), cell(Number(item.diferenca || 0), "Currency"),
        cell(item.faturamento_anterior === 0 && item.faturamento_atual > 0 ? "Novo" : Number(item.variacao_faturamento || 0) / 100, item.faturamento_anterior === 0 && item.faturamento_atual > 0 ? "" : "Percent"),
        cell(Number(item.participacao_anterior || 0) / 100, "Percent"), cell(Number(item.participacao_atual || 0) / 100, "Percent")
      ))];
      const teamRows = [header(["Profissional/Vendedor", "Serviços anterior (R$)", "Serviços atual (R$)", "Produtos anterior (R$)", "Produtos atual (R$)", "Total anterior (R$)", "Total atual (R$)", "Diferença (R$)"]), ...exportTeamRows.map(item => row(cell(item.nome), cell(Number(item.servicos_anterior || 0), "Currency"), cell(Number(item.servicos_atual || 0), "Currency"), cell(Number(item.produtos_anterior || 0), "Currency"), cell(Number(item.produtos_atual || 0), "Currency"), cell(Number(item.total_anterior || 0), "Currency"), cell(Number(item.total_atual || 0), "Currency"), cell(Number(item.diferenca || 0), "Currency")))];
      const categoriesRows = [header(["Tipo", "Categoria", "Qtd. anterior", "Qtd. atual", "Valor anterior (R$)", "Valor atual (R$)", "Diferença (R$)" ]), ...exportCategoryRows.map(item => row(cell(item.tipo), cell(item.categoria), cell(Number(item.quantidade_anterior || 0), "Number"), cell(Number(item.quantidade_atual || 0), "Number"), cell(Number(item.faturamento_anterior || 0), "Currency"), cell(Number(item.faturamento_atual || 0), "Currency"), cell(Number(item.diferenca || 0), "Currency")))];
      const rankingRows = [row(cell(`Ranking atual por ${comparativoMetric === "quantidade" ? "quantidade" : "faturamento"}`, "Subtitle")), header(["Posição", "Tipo", "Serviço/Produto", "Quantidade atual", "Faturamento atual (R$)" ]), ...exportRankingRows.map(item => row(cell(item.posicao, "Number"), cell(item.tipo), cell(item.nome), cell(Number(item.quantidade_atual || 0), "Number"), cell(Number(item.faturamento_atual || 0), "Currency")))];
      const seriesRows = [header(["Faixa do período", "Faturamento anterior (R$)", "Faturamento atual (R$)", "Diferença (R$)" ]), ...(data.serie || []).map(point => row(cell(point.rotulo), cell(Number(point.anterior || 0), "Currency"), cell(Number(point.atual || 0), "Currency"), cell(Number(point.atual || 0) - Number(point.anterior || 0), "Currency")))];
      const workbook = `<?xml version="1.0"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Styles><Style ss:ID="Default" ss:Name="Normal"><Alignment ss:Vertical="Center"/><Font ss:FontName="Arial" ss:Size="10"/></Style><Style ss:ID="Title"><Font ss:FontName="Arial" ss:Size="16" ss:Bold="1" ss:Color="#36564B"/></Style><Style ss:ID="Subtitle"><Font ss:FontName="Arial" ss:Size="11" ss:Bold="1"/></Style><Style ss:ID="Header"><Font ss:FontName="Arial" ss:Size="10" ss:Bold="1" ss:Color="#263B33"/><Interior ss:Color="#EAF0EE" ss:Pattern="Solid"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#A8B8B1"/></Borders></Style><Style ss:ID="Currency"><NumberFormat ss:Format="&quot;R$&quot; #,##0.00;[Red]-&quot;R$&quot; #,##0.00"/></Style><Style ss:ID="Number"><NumberFormat ss:Format="#,##0.###"/></Style><Style ss:ID="Percent"><NumberFormat ss:Format="0.00%"/></Style></Styles>${makeSheet("Visão Geral", summaryRows)}${makeSheet("Itens detalhados", detailsRows)}${makeSheet("Equipe", teamRows)}${makeSheet("Categorias", categoriesRows)}${makeSheet("Ranking atual", rankingRows)}${makeSheet("Evolução", seriesRows)}</Workbook>`;
      const url = URL.createObjectURL(new Blob([`\uFEFF${workbook}`], { type: "application/vnd.ms-excel;charset=utf-8" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `Comparativo_Desempenho_Atual_${comparativoAtualInicio}_${comparativoAtualFim}_Anterior_${comparativoAnteriorInicio}_${comparativoAnteriorFim}.xls`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    };
    const exportComparativoPdf = () => {
      const printWindow = window.open("", "_blank");
      if (!printWindow) {
        toast.error("Permita a abertura da janela para gerar o PDF.");
        return;
      }
      const htmlEscape = value => String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
      const table = (headers, rows) => `<table><thead><tr>${headers.map(value => `<th>${htmlEscape(value)}</th>`).join("")}</tr></thead><tbody>${rows.map(row => `<tr>${row.map(value => `<td>${htmlEscape(value)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
      const summaryRows = kpis.map(metric => {
        const values = data.resumo?.[metric.key] || { anterior: 0, atual: 0, diferenca: 0, variacao: 0 };
        const format = value => metric.money ? fmtBRL(value) : `${Number(value || 0).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}${metric.suffix || ""}`;
        return [metric.label, format(values.anterior), format(values.atual), format(values.diferenca), exportVariation(Number(values.atual || 0), Number(values.anterior || 0))];
      });
      const detailPdfRows = exportRows.map(item => [item.tipo, item.nome, Number(item.quantidade_anterior || 0).toLocaleString("pt-BR"), Number(item.quantidade_atual || 0).toLocaleString("pt-BR"), exportVariation(Number(item.quantidade_atual || 0), Number(item.quantidade_anterior || 0)), fmtBRL(item.faturamento_anterior), fmtBRL(item.faturamento_atual), fmtBRL(item.diferenca), exportVariation(Number(item.faturamento_atual || 0), Number(item.faturamento_anterior || 0)), `${Number(item.participacao_atual || 0).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`]);
      const teamPdfRows = exportTeamRows.map(item => [item.nome, fmtBRL(item.servicos_anterior), fmtBRL(item.servicos_atual), fmtBRL(item.produtos_anterior), fmtBRL(item.produtos_atual), fmtBRL(item.total_anterior), fmtBRL(item.total_atual), fmtBRL(item.diferenca)]);
      const categoryPdfRows = exportCategoryRows.map(item => [item.tipo, item.categoria, Number(item.quantidade_anterior || 0).toLocaleString("pt-BR"), Number(item.quantidade_atual || 0).toLocaleString("pt-BR"), fmtBRL(item.faturamento_anterior), fmtBRL(item.faturamento_atual), fmtBRL(item.diferenca)]);
      const rankingPdfRows = exportRankingRows.map(item => [item.posicao, item.tipo, item.nome, Number(item.quantidade_atual || 0).toLocaleString("pt-BR"), fmtBRL(item.faturamento_atual)]);
      const seriesPdfRows = (data.serie || []).map(point => [point.rotulo, fmtBRL(point.anterior), fmtBRL(point.atual), fmtBRL(Number(point.atual || 0) - Number(point.anterior || 0))]);
      const currentService = Number(current.receita_servicos || 0);
      const currentProduct = Number(current.receita_produtos || 0);
      const totalCurrent = Number(current.faturamento_total || 0);
      const mixPdfRows = [["Serviços", fmtBRL(prev.receita_servicos), fmtBRL(currentService), `${totalCurrent ? (currentService / totalCurrent * 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 }) : "0"}%`], ["Produtos", fmtBRL(prev.receita_produtos), fmtBRL(currentProduct), `${totalCurrent ? (currentProduct / totalCurrent * 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 }) : "0"}%`]];
      const filtersHtml = exportFilters.map(([label, value]) => `<span><strong>${htmlEscape(label)}:</strong> ${htmlEscape(value)}</span>`).join("");
      printWindow.document.open();
      printWindow.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Comparativo de Desempenho</title><style>
        @page{size:A4 landscape;margin:12mm}*{box-sizing:border-box}body{font:10px/1.4 Arial,sans-serif;color:#27272a;margin:0}h1{font-size:20px;color:#36564b;margin:0 0 4px}h2{font-size:14px;color:#36564b;margin:18px 0 6px;break-after:avoid}p{margin:3px 0}.meta{display:flex;gap:20px;flex-wrap:wrap;margin:9px 0 12px}.filters{padding:8px 10px;background:#f4f7f5;border:1px solid #d4ded9;display:flex;gap:16px;flex-wrap:wrap;margin-bottom:12px}.note{color:#52525b;font-size:9px;margin:8px 0 14px}table{border-collapse:collapse;width:100%;margin:0 0 12px;table-layout:auto}thead{display:table-header-group}th,td{border:1px solid #d4d4d8;padding:5px 6px;text-align:left;vertical-align:top}th{background:#eaf0ee;color:#263b33;font-weight:700}td:nth-child(n+3){white-space:nowrap}tbody tr{break-inside:avoid}section{break-inside:auto}.detail{font-size:8px}.detail th,.detail td{padding:3px 4px}.page-break{break-before:page}.footer{margin-top:12px;border-top:1px solid #d4d4d8;padding-top:5px;color:#71717a;font-size:8px}
        </style></head><body><h1>Comparativo de Desempenho</h1><div class="meta"><span><strong>Período atual:</strong> ${htmlEscape(dateRangeLabel(data.periodos?.atual))}</span><span><strong>Período anterior:</strong> ${htmlEscape(dateRangeLabel(data.periodos?.anterior))}</span></div><div class="filters">${filtersHtml}</div><p class="note">Receitas consideram atendimentos concluídos pela data do atendimento e vendas pagas pela data da venda. A variação compara o período atual com o anterior. “Novo” indica ausência de valor no período anterior. ${htmlEscape(data.observacao_conversao || "")}</p>
        <h2>Resumo dos indicadores</h2>${table(["Indicador", "Anterior", "Atual", "Diferença", "Variação"], summaryRows)}
        <h2>Composição da receita atual</h2>${table(["Tipo", "Receita anterior", "Receita atual", "Participação atual"], mixPdfRows)}
        <h2>Evolução do faturamento</h2>${table(["Faixa do período", "Anterior", "Atual", "Diferença"], seriesPdfRows)}
        <h2>Ranking atual: serviços e produtos</h2>${table(["Posição", "Tipo", "Serviço/Produto", "Quantidade", "Faturamento"], rankingPdfRows)}
        <h2>Desempenho por equipe</h2>${table(["Profissional/Vendedor", "Serviços ant.", "Serviços atual", "Produtos ant.", "Produtos atual", "Total ant.", "Total atual", "Diferença"], teamPdfRows)}
        <h2>Faturamento por categoria</h2>${table(["Tipo", "Categoria", "Qtd. ant.", "Qtd. atual", "Valor ant.", "Valor atual", "Diferença"], categoryPdfRows)}
        <div class="page-break"></div><h2>Detalhamento por serviço e produto</h2>${table(["Tipo", "Serviço/Produto", "Qtd. ant.", "Qtd. atual", "Var. qtd.", "Valor ant.", "Valor atual", "Diferença", "Var. valor", "Part. atual"], detailPdfRows)}
        <div class="footer">Relatório gerado em ${htmlEscape(formatAgendaDateTime(new Date()))}.</div>
        <script>window.addEventListener('load',()=>setTimeout(()=>window.print(),250));</script></body></html>`);
      printWindow.document.close();
    };
    return (
      <div className="comparativo-desempenho-report space-y-5 print-full-width">
        <div className="flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-zinc-600 dark:text-zinc-300">Atual: {dateRangeLabel(data.periodos?.atual)}</p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">Anterior: {dateRangeLabel(data.periodos?.anterior)}</p>
            <p className="max-w-3xl text-[10px] leading-relaxed text-zinc-400">A receita inclui atendimentos concluídos e vendas pagas. A taxa de conversão indica o percentual de registros finalizados, excluindo os cancelados.</p>
            {(comparativoDrilldown.id || comparativoColaborador !== "todos" || comparativoTipo !== "todos") && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="rounded-full bg-[#EAF0EE] px-2.5 py-1 text-[10px] font-semibold text-[#49675B] dark:bg-zinc-800 dark:text-[#B8D6C7]">
                  {comparativoDrilldown.label || (comparativoTipo === "servicos" ? "Apenas serviços" : comparativoTipo === "produtos" ? "Apenas produtos" : "Filtro aplicado")}
                </span>
                {comparativoDrilldown.id && <Button size="sm" variant="outline" className="h-9 border-[#648775] px-3 text-xs font-semibold text-[#3A4F4A] hover:bg-[#EAF0EE] dark:text-[#D7E7DF] dark:hover:bg-zinc-800" onClick={() => applyComparativoFilter({ tipo: "", id: "", label: "" })}>Voltar à visão geral</Button>}
              </div>
            )}
          </div>
          <div className="no-print flex flex-wrap gap-2">
            <Button variant="outline" size="sm" className="h-9" onClick={exportComparativoExcel}><FileText className="mr-1.5 h-4 w-4" />Excel</Button>
            <Button variant="outline" size="sm" className="h-9" onClick={exportComparativoPdf}><Printer className="mr-1.5 h-4 w-4" />PDF</Button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-3">
          {kpis.map((metric) => {
            const values = data.resumo?.[metric.key] || { anterior: 0, atual: 0, variacao: 0 };
            const Icon = metric.icon;
            const format = value => formatKpi(metric.key, value);
            return (
              <div key={metric.key} className="rounded-2xl border border-zinc-200 bg-white p-3 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-5">
                <div className="mb-3 flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wide text-zinc-700 dark:text-zinc-200 sm:text-xs">{metric.label}</span>
                    <Popover>
                      <PopoverTrigger asChild>
                        <button type="button" aria-label={`Ajuda: ${metric.label}`} className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#648775] dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white">
                          <HelpCircle className="h-4 w-4" />
                        </button>
                      </PopoverTrigger>
                      <PopoverContent side="top" align="start" collisionPadding={12} className="w-[340px] max-w-[calc(100vw-24px)] max-h-[var(--radix-popover-content-available-height)] overflow-y-auto border-zinc-200 bg-white text-sm leading-relaxed text-zinc-800 shadow-lg dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100">
                        <p className="mb-1 font-semibold">{metric.label}</p>
                        <AjudaIndicador indicador={metric.key} dados={data} />
                      </PopoverContent>
                    </Popover>
                  </div>
                  <Icon className="h-4 w-4 text-[#84A59D]" />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-zinc-500">Anterior</span><span className="whitespace-nowrap text-[13px] font-semibold text-zinc-600 dark:text-zinc-300 sm:text-sm">{format(values.anterior)}</span>
                </div>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-zinc-700 dark:text-zinc-200">Atual</span><span className="whitespace-nowrap text-base font-bold text-zinc-900 dark:text-zinc-100 sm:text-lg">{format(values.atual)}</span>
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-zinc-100 pt-3 dark:border-zinc-800">
                  <span className="text-[11px] text-zinc-500">Variação</span>
                  <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${changeClass(values.diferenca || 0)}`}>{pctLabel(values)}</span>
                </div>
              </div>
            );
          })}
        </div>

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-5">
            <div className="mb-4"><h3 className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">Evolução do faturamento</h3><p className="mt-1 text-[11px] text-zinc-500">Comparação por {current.granularidade === "mês" ? "mês do período" : "dia do período"}.</p></div>
            <div className="h-[250px] w-full sm:h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.serie || []} margin={{ top: 8, right: 12, bottom: 4, left: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" />
                  <XAxis dataKey="rotulo" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 10 }} tickFormatter={(value) => `R$${Number(value).toLocaleString("pt-BR")}`} />
                  <ChartTooltip formatter={(value) => fmtBRL(value)} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Line type="monotone" dataKey="atual" name="Atual" stroke="#648775" strokeWidth={3} dot={false} />
                  <Line type="monotone" dataKey="anterior" name="Anterior" stroke="#D5A866" strokeWidth={2} strokeDasharray="5 4" dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-5">
            <div className="mb-2"><h3 className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">Mix de receita atual</h3><p className="mt-1 text-[11px] text-zinc-500">Clique em uma fatia para filtrar todos os indicadores.</p></div>
            {currentMix.length ? (
              <div className="h-[250px] w-full sm:h-[300px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={currentMix} dataKey="valor" nameKey="name" cx="50%" cy="50%" outerRadius={78} innerRadius={46} paddingAngle={3} onClick={(entry) => { const tipoReceita = (entry?.payload || entry)?.tipo; if (tipoReceita) applyComparativoFilter({ tipo: "tipo_receita", id: tipoReceita, label: tipoReceita === "servicos" ? "Receita de serviços" : "Receita de produtos" }); }} cursor="pointer">
                      {currentMix.map((entry) => <Cell key={entry.tipo} fill={entry.tipo === "servicos" ? "#84A59D" : "#D5A866"} />)}
                    </Pie>
                    <ChartTooltip formatter={(value) => fmtBRL(value)} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            ) : <p className="flex h-[250px] items-center justify-center text-xs text-zinc-400 sm:h-[300px]">Sem faturamento no período atual.</p>}
          </section>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white px-4 py-3 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="max-w-2xl"><h3 className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">Ranking de serviços e produtos</h3><p className="mt-1 text-xs text-zinc-600">Faturamento ordena pelo valor em reais. Quantidade ordena pelo número de serviços realizados ou unidades de produtos vendidas. Essa escolha afeta somente os dois rankings abaixo.</p></div>
          <div className="flex gap-1 rounded-lg bg-zinc-100 p-1 dark:bg-zinc-800">
            {[{ value: "faturamento", label: "Valor faturado (R$)" }, { value: "quantidade", label: "Qtd. realizada/vendida" }].map(option => (
              <Button key={option.value} size="sm" variant={comparativoMetric === option.value ? "default" : "ghost"} className={`h-8 px-3 text-[11px] ${comparativoMetric === option.value ? "bg-[#648775] text-white hover:bg-[#527163]" : ""}`} onClick={() => setComparativoMetric(option.value)}>{option.label}</Button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {rankingChart("Serviços mais realizados", "servico", topServices)}
          {rankingChart("Produtos mais vendidos", "produto", topProducts)}
        </div>

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-5">
            <div className="mb-3"><h3 className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">Receita atribuída por profissional/vendedor</h3></div>
            <div className="mb-4 rounded-xl border border-[#D5A866]/50 bg-[#FBF7EF] p-3.5 text-sm leading-relaxed text-zinc-800 dark:border-[#D5A866]/40 dark:bg-zinc-800 dark:text-zinc-100">
              <p><strong>Como este valor é calculado:</strong> o gráfico soma os serviços vinculados a cada profissional e os produtos vendidos por cada pessoa.</p>
              <p className="mt-2 border-t border-[#D5A866]/30 pt-2">O <strong>Faturamento Diário</strong> soma o valor pago de cada atendimento completo, sem separar por profissional. Por isso, os valores podem ser diferentes. Este gráfico mostra receita atribuída, não comissão.</p>
            </div>
            <p className="mb-2 text-xs text-zinc-600">Clique em uma barra para filtrar os indicadores.</p>
            {topTeam.length ? <div className="h-[250px] w-full sm:h-[300px]"><ResponsiveContainer width="100%" height="100%"><BarChart data={topTeam} layout="vertical" margin={{ top: 4, right: 18, bottom: 4, left: 8 }}>
              <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e4e4e7" /><XAxis type="number" tick={{ fontSize: 10 }} tickFormatter={(value) => `R$${Number(value).toLocaleString("pt-BR")}`} /><YAxis type="category" dataKey="nome" width={118} tick={{ fontSize: 10 }} /><ChartTooltip formatter={(value) => fmtBRL(value)} /><Bar dataKey="faturamento_atual" name="Receita atribuída" fill="#648775" radius={[0, 5, 5, 0]} cursor="pointer" onClick={(entry) => { const row = entry?.payload || entry; if (row?.colaborador_id && row.colaborador_id !== "sem_profissional") applyComparativoFilter({ tipo: "profissional", id: row.colaborador_id, label: row.nome }); }} />
            </BarChart></ResponsiveContainer></div> : <p className="flex h-[250px] items-center justify-center text-xs text-zinc-400 sm:h-[300px]">Sem dados neste período.</p>}
          </section>
          <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-5">
            <div className="mb-3"><h3 className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">Faturamento por categoria</h3><p className="mt-1 text-[11px] text-zinc-500">Clique em uma barra para filtrar serviços ou produtos da categoria.</p></div>
            {topCategories.length ? <div className="h-[250px] w-full sm:h-[300px]"><ResponsiveContainer width="100%" height="100%"><BarChart data={topCategories} layout="vertical" margin={{ top: 4, right: 18, bottom: 4, left: 8 }}>
              <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e4e4e7" /><XAxis type="number" tick={{ fontSize: 10 }} tickFormatter={(value) => `R$${Number(value).toLocaleString("pt-BR")}`} /><YAxis type="category" dataKey="categoria" width={118} tick={{ fontSize: 10 }} /><ChartTooltip formatter={(value) => fmtBRL(value)} /><Bar dataKey="faturamento_atual" name="Faturamento" fill="#D5A866" radius={[0, 5, 5, 0]} cursor="pointer" onClick={(entry) => { const row = entry?.payload || entry; if (row?.categoria_id) applyComparativoFilter({ tipo: `categoria_${row.entidade_tipo}`, id: row.categoria_id, label: `${row.tipo}: ${row.categoria}` }); }} />
            </BarChart></ResponsiveContainer></div> : <p className="flex h-[250px] items-center justify-center text-xs text-zinc-400 sm:h-[300px]">Sem dados neste período.</p>}
          </section>
        </div>

        <section className="rounded-2xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-zinc-100 px-4 py-4 dark:border-zinc-800 sm:px-5">
            <div><h3 className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">Análise horizontal por serviço e produto</h3><p className="mt-1 text-[11px] text-zinc-500">Variações usam (atual − anterior) ÷ anterior. Itens novos aparecem como “Novo”.</p></div>
            <span className="text-[10px] text-zinc-500">Participação exibida sobre o faturamento total de cada período.</span>
          </div>
          {(data.itens || []).length ? (
            <>
            <div className="hidden overflow-x-auto sm:block">
              <table className="min-w-[1100px] w-full text-left text-xs">
                <thead className="bg-zinc-50 text-[10px] uppercase tracking-wider text-zinc-500 dark:bg-zinc-950/40">
                  <tr><th className="px-4 py-3">Serviço / Produto</th><th className="px-3 py-3 text-right">Qtd. anterior</th><th className="px-3 py-3 text-right">Qtd. atual</th><th className="px-3 py-3 text-right">Var. qtd.</th><th className="px-3 py-3 text-right">Anterior</th><th className="px-3 py-3 text-right">Atual</th><th className="px-3 py-3 text-right">Diferença</th><th className="px-3 py-3 text-right">Var. fat.</th><th className="px-3 py-3 text-right">Part. ant.</th><th className="px-4 py-3 text-right">Part. atual</th></tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {data.itens.map(row => {
                    const isNew = row.faturamento_anterior === 0 && row.faturamento_atual > 0;
                    return <tr key={row.chave} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-800/40">
                      <td className="px-4 py-3"><button className="block text-left font-semibold text-zinc-800 hover:text-[#648775] dark:text-zinc-100" onClick={() => applyComparativoFilter({ tipo: row.entidade_tipo, id: row.entidade_id, label: row.nome })}>{row.nome}</button><span className="mt-0.5 block text-[10px] text-zinc-500">{row.tipo} · {row.categoria}</span></td>
                      <td className="px-3 py-3 text-right text-zinc-600 dark:text-zinc-300">{Number(row.quantidade_anterior || 0).toLocaleString("pt-BR", { maximumFractionDigits: 3 })}</td>
                      <td className="px-3 py-3 text-right font-semibold text-zinc-800 dark:text-zinc-100">{Number(row.quantidade_atual || 0).toLocaleString("pt-BR", { maximumFractionDigits: 3 })}</td>
                      <td className={`px-3 py-3 text-right font-semibold ${row.variacao_quantidade >= 0 ? "text-emerald-700 dark:text-emerald-400" : "text-rose-700 dark:text-rose-400"}`}>{row.quantidade_anterior === 0 && row.quantidade_atual > 0 ? "Novo" : `${row.variacao_quantidade > 0 ? "+" : ""}${Number(row.variacao_quantidade || 0).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`}</td>
                      <td className="px-3 py-3 text-right text-zinc-600 dark:text-zinc-300">{fmtBRL(row.faturamento_anterior)}</td>
                      <td className="px-3 py-3 text-right font-semibold text-zinc-800 dark:text-zinc-100">{fmtBRL(row.faturamento_atual)}</td>
                      <td className={`px-3 py-3 text-right font-semibold ${row.diferenca >= 0 ? "text-emerald-700 dark:text-emerald-400" : "text-rose-700 dark:text-rose-400"}`}>{row.diferenca > 0 ? "+" : ""}{fmtBRL(row.diferenca)}</td>
                      <td className={`px-3 py-3 text-right font-semibold ${row.variacao_faturamento >= 0 ? "text-emerald-700 dark:text-emerald-400" : "text-rose-700 dark:text-rose-400"}`}>{isNew ? "Novo" : `${row.variacao_faturamento > 0 ? "+" : ""}${Number(row.variacao_faturamento || 0).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`}</td>
                      <td className="px-3 py-3 text-right text-zinc-500">{Number(row.participacao_anterior || 0).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%</td>
                      <td className="px-4 py-3 text-right text-zinc-700 dark:text-zinc-300">{Number(row.participacao_atual || 0).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%</td>
                    </tr>;
                  })}
                </tbody>
              </table>
            </div>
            <div className="space-y-3 p-3 sm:hidden">
              {data.itens.map(row => {
                const isNew = row.faturamento_anterior === 0 && row.faturamento_atual > 0;
                const changeColor = (value) => value >= 0 ? "text-emerald-800 dark:text-emerald-300" : "text-rose-800 dark:text-rose-300";
                return (
                  <article key={`${row.chave}-mobile`} className="rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-700 dark:bg-zinc-900">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <button className="text-left text-sm font-semibold leading-snug text-zinc-900 dark:text-zinc-100" onClick={() => applyComparativoFilter({ tipo: row.entidade_tipo, id: row.entidade_id, label: row.nome })}>{row.nome}</button>
                        <p className="mt-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">{row.tipo} · {row.categoria}</p>
                      </div>
                      <span className={`shrink-0 rounded-full px-2 py-1 text-xs font-bold ${changeColor(row.variacao_faturamento)}`}>{isNew ? "Novo" : `${row.variacao_faturamento > 0 ? "+" : ""}${Number(row.variacao_faturamento || 0).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`}</span>
                    </div>
                    <dl className="mt-3 space-y-2 border-t border-zinc-100 pt-3 text-xs dark:border-zinc-800">
                      <div className="flex items-baseline justify-between gap-2"><dt className="text-zinc-700 dark:text-zinc-300">Quantidade</dt><dd className="text-right font-semibold text-zinc-900 dark:text-zinc-100">{Number(row.quantidade_anterior || 0).toLocaleString("pt-BR", { maximumFractionDigits: 3 })} <span className="font-normal text-zinc-600 dark:text-zinc-300">→</span> {Number(row.quantidade_atual || 0).toLocaleString("pt-BR", { maximumFractionDigits: 3 })} <span className={`ml-1 font-bold ${changeColor(row.variacao_quantidade)}`}>{row.quantidade_anterior === 0 && row.quantidade_atual > 0 ? "Novo" : `${row.variacao_quantidade > 0 ? "+" : ""}${Number(row.variacao_quantidade || 0).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`}</span></dd></div>
                      <div className="flex items-baseline justify-between gap-2"><dt className="text-zinc-700 dark:text-zinc-300">Faturamento</dt><dd className="text-right font-semibold text-zinc-900 dark:text-zinc-100">{fmtBRL(row.faturamento_anterior)} <span className="font-normal text-zinc-600 dark:text-zinc-300">→</span> {fmtBRL(row.faturamento_atual)}</dd></div>
                      <div className="flex items-baseline justify-between gap-2"><dt className="text-zinc-700 dark:text-zinc-300">Diferença</dt><dd className={`text-right font-semibold ${changeColor(row.diferenca)}`}>{row.diferenca > 0 ? "+" : ""}{fmtBRL(row.diferenca)}</dd></div>
                      <div className="flex items-baseline justify-between gap-2"><dt className="text-zinc-700 dark:text-zinc-300">Participação ant. / atual</dt><dd className="text-right font-semibold text-zinc-800 dark:text-zinc-200">{Number(row.participacao_anterior || 0).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% / {Number(row.participacao_atual || 0).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%</dd></div>
                    </dl>
                  </article>
                );
              })}
            </div>
            </>
          ) : <p className="p-8 text-center text-xs text-zinc-400">Nenhum serviço ou produto faturado nos períodos selecionados.</p>}
        </section>
      </div>
    );
  };

  const sortedAndFilteredServicos = (resultadoOperacional?.servicos || [])
    .filter(s => s.servico_nome.toLowerCase().includes(searchOperServico.toLowerCase()))
    .sort((a, b) => {
      const valA = a[sortServicoField];
      const valB = b[sortServicoField];
      if (typeof valA === 'string') {
        return sortServicoDirection === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
      }
      return sortServicoDirection === 'asc' ? valA - valB : valB - valA;
    });

  const sortedAndFilteredProdutos = (resultadoOperacional?.produtos || [])
    .filter(p => p.produto_nome.toLowerCase().includes(searchOperProduto.toLowerCase()))
    .sort((a, b) => {
      const valA = a[sortProdutoField];
      const valB = b[sortProdutoField];
      if (typeof valA === 'string') {
        return sortProdutoDirection === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
      }
      return sortProdutoDirection === 'asc' ? valA - valB : valB - valA;
    });

  const rentabilidadeProdutosTotalPages = Math.ceil(sortedAndFilteredProdutos.length / REPORT_PAGE_SIZE);
  const rentabilidadeProdutosActivePage = Math.min(Math.max(1, rentabilidadeProdutosPage), Math.max(1, rentabilidadeProdutosTotalPages));
  const paginatedRentabilidadeProdutos = sortedAndFilteredProdutos.slice(
    (rentabilidadeProdutosActivePage - 1) * REPORT_PAGE_SIZE,
    rentabilidadeProdutosActivePage * REPORT_PAGE_SIZE
  );

  const sortedAndFilteredVendas = (resultadoOperacional?.vendas || [])
    .filter(v => 
      v.cliente.toLowerCase().includes(searchOperVenda.toLowerCase()) ||
      v.profissional.toLowerCase().includes(searchOperVenda.toLowerCase()) ||
      v.numero.toLowerCase().includes(searchOperVenda.toLowerCase())
    )
    .sort((a, b) => {
      const valA = a[sortVendaField];
      const valB = b[sortVendaField];
      if (typeof valA === 'string') {
        return sortVendaDirection === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
      }
      return sortVendaDirection === 'asc' ? valA - valB : valB - valA;
    });

  const totalsVendas = sortedAndFilteredVendas.reduce((acc, v) => {
    acc.produtos = Number((acc.produtos + (v.valor_produtos || 0)).toFixed(2));
    acc.servicos = Number((acc.servicos + (v.valor_servicos || 0)).toFixed(2));
    acc.faturamento = Number((acc.faturamento + (v.faturamento_total || 0)).toFixed(2));
    acc.cmv = Number((acc.cmv + (v.cmv || 0)).toFixed(2));
    acc.comissao = Number((acc.comissao + (v.comissao || 0)).toFixed(2));
    acc.taxas = Number((acc.taxas + (v.taxas || 0)).toFixed(2));
    acc.resultado = Number((acc.resultado + (v.resultado_operacional || 0)).toFixed(2));
    return acc;
  }, { produtos: 0, servicos: 0, faturamento: 0, cmv: 0, comissao: 0, taxas: 0, resultado: 0 });

  const totalMargemVendas = totalsVendas.faturamento > 0 ? (totalsVendas.resultado / totalsVendas.faturamento) * 100 : 0;

  const totalsServicos = sortedAndFilteredServicos.reduce((acc, s) => {
    acc.quantidade = Number((acc.quantidade + (s.quantidade || 0)).toFixed(3));
    acc.faturamento = Number((acc.faturamento + (s.faturamento || 0)).toFixed(2));
    acc.insumos = Number((acc.insumos + (s.insumos || 0)).toFixed(2));
    acc.comissao = Number((acc.comissao + (s.comissao || 0)).toFixed(2));
    acc.taxas = Number((acc.taxas + (s.taxas || 0)).toFixed(2));
    acc.resultado = Number((acc.resultado + (s.resultado_operacional || 0)).toFixed(2));
    return acc;
  }, { quantidade: 0, faturamento: 0, insumos: 0, comissao: 0, taxas: 0, resultado: 0 });

  const totalMargemServicos = totalsServicos.faturamento > 0 ? (totalsServicos.resultado / totalsServicos.faturamento) * 100 : 0;

  const totalsProdutos = sortedAndFilteredProdutos.reduce((acc, p) => {
    acc.quantidade = Number((acc.quantidade + (p.quantidade || 0)).toFixed(3));
    acc.faturamento = Number((acc.faturamento + (p.faturamento || 0)).toFixed(2));
    acc.cmv = Number((acc.cmv + (p.cmv || 0)).toFixed(2));
    acc.comissao = Number((acc.comissao + (p.comissao || 0)).toFixed(2));
    acc.taxas = Number((acc.taxas + (p.taxas || 0)).toFixed(2));
    acc.resultado = Number((acc.resultado + (p.resultado_operacional || 0)).toFixed(2));
    return acc;
  }, { quantidade: 0, faturamento: 0, cmv: 0, comissao: 0, taxas: 0, resultado: 0 });

  const totalMargemProdutos = totalsProdutos.faturamento > 0 ? (totalsProdutos.resultado / totalsProdutos.faturamento) * 100 : 0;

  const handleSelectReport = (reportId) => {
    if (!canViewReport(user, reportId)) return;
    setNumeroNotaEntrada("");
    setSelectedReport(reportId);
    setTab(reportId);
    setIsGenerated(false);
    setMobileFiltersOpen(true);
    setGeneratedFilters(null);
    setEstoqueReportData(null);
    setSearchEstoqueQuery("");
    setSortEstoqueField("");
    setSortEstoqueDirection("asc");
    setEstoquePage(1);
  };

  const handleGenerate = () => {
    if (!canViewReport(user, tab)) {
      toast.error("Você não tem permissão para visualizar este relatório.");
      return;
    }
    if ((mensal || tab === "faturamento_diario") && (!from || !to || from > to)) return toast.error("Informe um período válido.");
    const nextProdutosPage = tab === "produtos" ? 1 : produtosPage;
    if (tab === "produtos") {
      setProdutosPage(1);
    }
    if (tab === "estoque_entradas") {
      if (!from || !to || from > to) return toast.error("Informe um período válido.");
      if (categoriesList.length && !filterEstoqueCategorias.length) return toast.error("Selecione ao menos uma categoria ou marque todas.");
      setSearchEstoqueQuery("");
    }
    setIsGenerated(true);
    setMobileFiltersOpen(false);
    setEstoquePage(1);
    setGeneratedFilters({
      meses: mensal ? meses : [],
      from, to, colaboradorId, filterCaixaRecebedor, filterCaixaForma, filterCaixaOrigem, filterCaixaCliente, filterCaixaStatus,
      filterColaborador, filterProduto, filterCategoria, filterFormaPagamento, filterCliente, filterStatus,
      filterColaboradorServico, filterServico, filterFormaPagamentoServico, filterClienteServico, filterStatusServico,
      filterDreCategory, filterDreStatus,
      filterOperacionalColab, filterOperacionalCatServico, filterOperacionalCatProduto,
      numeroNotaEntrada: numeroNotaEntrada.trim(),
      filterEstoqueCategorias, filterEstoqueProduto, filterFornecedorEntradas, filterApenasVariacao,
      filterClienteCancelados,
      comparativoAtualInicio, comparativoAtualFim, comparativoAnteriorInicio, comparativoAnteriorFim,
      comparativoTipo, comparativoColaborador, comparativoDrilldown
    });
    reload({ produtosPage: nextProdutosPage });
  };

  const handleProdutosPageChange = (page) => {
    setProdutosPage(page);
    reload({ produtosPage: page });
  };

  const hasChanges = generatedFilters && (
    (mensal && generatedFilters.meses?.join() !== meses.join()) ||
    generatedFilters.from !== from ||
    generatedFilters.to !== to ||
    (tab === "caixa" && (
      generatedFilters.colaboradorId !== colaboradorId ||
      generatedFilters.filterCaixaRecebedor !== filterCaixaRecebedor ||
      generatedFilters.filterCaixaForma !== filterCaixaForma ||
      generatedFilters.filterCaixaOrigem !== filterCaixaOrigem ||
      generatedFilters.filterCaixaCliente !== filterCaixaCliente ||
      generatedFilters.filterCaixaStatus !== filterCaixaStatus
    )) ||
    (tab === "dre" && (generatedFilters.filterDreCategory !== filterDreCategory || generatedFilters.filterDreStatus !== filterDreStatus)) ||
    (tab === "produtos" && (
      generatedFilters.filterColaborador !== filterColaborador ||
      generatedFilters.filterProduto !== filterProduto ||
      generatedFilters.filterCategoria !== filterCategoria ||
      generatedFilters.filterFormaPagamento !== filterFormaPagamento ||
      generatedFilters.filterCliente !== filterCliente ||
      generatedFilters.filterStatus !== filterStatus
    )) ||
    (tab === "servicos" && (
      generatedFilters.filterColaboradorServico !== filterColaboradorServico ||
      generatedFilters.filterServico !== filterServico ||
      generatedFilters.filterFormaPagamentoServico !== filterFormaPagamentoServico ||
      generatedFilters.filterClienteServico !== filterClienteServico ||
      generatedFilters.filterStatusServico !== filterStatusServico
    )) ||
    (["resultado_consolidado", "rentabilidade_servicos", "rentabilidade_produtos", "analitico_vendas"].includes(tab) && (
      generatedFilters.filterOperacionalColab !== filterOperacionalColab ||
      generatedFilters.filterOperacionalCatServico !== filterOperacionalCatServico ||
      generatedFilters.filterOperacionalCatProduto !== filterOperacionalCatProduto
    )) ||
    (tab === "agendamentos_cancelados" && (
      generatedFilters.filterClienteCancelados !== filterClienteCancelados
    )) ||
    (tab === "comparativo_desempenho" && (
      generatedFilters.comparativoAtualInicio !== comparativoAtualInicio ||
      generatedFilters.comparativoAtualFim !== comparativoAtualFim ||
      generatedFilters.comparativoAnteriorInicio !== comparativoAnteriorInicio ||
      generatedFilters.comparativoAnteriorFim !== comparativoAnteriorFim ||
      generatedFilters.comparativoTipo !== comparativoTipo ||
      generatedFilters.comparativoColaborador !== comparativoColaborador ||
      JSON.stringify(generatedFilters.comparativoDrilldown) !== JSON.stringify(comparativoDrilldown)
    )) ||
    (tab && tab.startsWith("estoque") && (
      JSON.stringify(generatedFilters.filterEstoqueCategorias) !== JSON.stringify(filterEstoqueCategorias) ||
      (usaProdutoEstoque(tab) && generatedFilters.filterEstoqueProduto !== filterEstoqueProduto) ||
      (tab === "estoque_entradas" && generatedFilters.numeroNotaEntrada !== numeroNotaEntrada.trim()) ||
      (usaFornecedor(tab) && generatedFilters.filterFornecedorEntradas !== filterFornecedorEntradas) ||
      (tab === "estoque_variacao_preco" && generatedFilters.filterApenasVariacao !== filterApenasVariacao)
    ))
  );

  useEffect(() => {
    if (!isGenerated || tab !== "produtos" || hasChanges) return;
    const timer = setTimeout(() => {
      setProdutosPage(1);
      reload({ produtosPage: 1, produtoSearch: searchQuery });
    }, 350);
    return () => clearTimeout(timer);
  }, [searchQuery, tab, selectedReport]);

  const renderEstoqueReport = (tabName) => {
    if (tabName !== selectedReport) return null;
    if (!isGenerated) {
      return (
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-8 text-center text-zinc-500 max-w-lg mx-auto shadow-sm">
          <Package className="w-12 h-12 text-[#84A59D] mx-auto mb-4 animate-pulse" />
          <h3 className="text-lg font-bold text-zinc-800 dark:text-zinc-200 mb-2">Relatório Pronto para Consulta</h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mb-4 leading-relaxed">
            Selecione as categorias de produtos e utilize os filtros temporais acima para personalizar seu relatório de estoque. Clique em "Gerar Consulta" para visualizar.
          </p>
        </div>
      );
    }

    if (loadingReport) {
      return (
        <div className="flex flex-col items-center justify-center p-12 text-zinc-500">
          <span className="w-8 h-8 border-4 border-[#84A59D] border-t-transparent rounded-full animate-spin mb-4"></span>
          <p className="text-xs font-semibold">Buscando informações no estoque...</p>
        </div>
      );
    }

    if (!estoqueReportData) {
      return (
        <div className="text-center p-8 text-zinc-400">
          Nenhum dado encontrado para o período ou filtros selecionados.
        </div>
      );
    }

    let dataList = [];
    let kpis = [];
    let headers = [];
    let rowRenderer = null;
    let exportTitle = "";
    let exportHeaders = [];
    let exportKeys = [];

    if (tabName === "estoque_atual") {
      dataList = estoqueReportData.produtos || [];
      exportTitle = "Estoque Atual";
      exportHeaders = ["Produto", "Categoria", "Estoque Físico", "Unidade", "Estoque Mínimo", "Custo Unitário", "Custo Total", "Preço Venda", "Venda Total", "Status"];
      exportKeys = ["produto_nome", "categoria_nome", "quantidade_estoque", "unidade_medida", "estoque_minimo", "custo_unitario", "valor_total_custo", "preco_venda", "valor_total_venda", "situacao"];

      const totalItens = estoqueReportData.totais?.total_itens || 0;
      const totalCusto = estoqueReportData.totais?.total_custo || 0;
      const totalVenda = estoqueReportData.totais?.total_venda || 0;
      const itensAlerta = estoqueReportData.totais?.itens_alerta || 0;

      kpis = [
        { label: "Total de Itens", value: totalItens, icon: Package, color: "text-blue-500", bg: "bg-blue-50" },
        { label: "Custo Total em Estoque", value: fmtBRL(totalCusto), icon: Coins, color: "text-amber-500", bg: "bg-amber-50" },
        { label: "Valor Total de Venda", value: fmtBRL(totalVenda), icon: TrendingUp, color: "text-emerald-500", bg: "bg-emerald-50" },
        { label: "Itens em Alerta Mínimo", value: itensAlerta, icon: AlertTriangle, color: "text-rose-500", bg: "bg-rose-50" }
      ];

      headers = [
        { label: "Produto", key: "produto_nome" },
        { label: "Categoria", key: "categoria_nome" },
        { label: "Estoque Físico", key: "quantidade_estoque" },
        { label: "Estoque Mínimo", key: "estoque_minimo" },
        { label: "Custo Unitário", key: "custo_unitario" },
        { label: "Custo Total", key: "valor_total_custo" },
        { label: "Preço Venda", key: "preco_venda" },
        { label: "Venda Total", key: "valor_total_venda" },
        { label: "Situação", key: "situacao" }
      ];

      rowRenderer = (item) => {
        const isAlerta = item.quantidade_estoque <= item.estoque_minimo;
        return (
          <>
            <td className="px-4 py-2.5 font-medium text-zinc-850 dark:text-zinc-100">{item.produto_nome}</td>
            <td className="px-4 py-2.5 text-zinc-500">{item.categoria_nome || "-"}</td>
            <td className="px-4 py-2.5 text-zinc-700 dark:text-zinc-350">{formatReportQuantidade(item.quantidade_estoque, item)}</td>
            <td className="px-4 py-2.5 text-zinc-500">{formatReportQuantidade(item.estoque_minimo, item)}</td>
            <td className="px-4 py-2.5 text-zinc-700 dark:text-zinc-350">{fmtBRL(item.custo_unitario)}</td>
            <td className="px-4 py-2.5 text-zinc-700 dark:text-zinc-350 font-semibold">{fmtBRL(item.valor_total_custo)}</td>
            <td className="px-4 py-2.5 text-zinc-700 dark:text-zinc-350">{fmtBRL(item.preco_venda)}</td>
            <td className="px-4 py-2.5 text-zinc-700 dark:text-zinc-350 font-semibold">{fmtBRL(item.valor_total_venda)}</td>
            <td className="px-4 py-2.5">
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap ${isAlerta ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/30 dark:text-rose-400 dark:border-rose-800/50' : 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-400 dark:border-emerald-800/50'}`}>
                {isAlerta ? 'Alerta Mínimo' : 'OK'}
              </span>
            </td>
          </>
        );
      };
    }
    else if (tabName === "estoque_movimentacao") {
      dataList = estoqueReportData.movimentacoes || [];
      exportTitle = "Movimentação de Estoque";
      exportHeaders = ["Data/Hora", "Produto", "Categoria", "Tipo", "Quantidade", "Responsável", "Motivo"];
      exportKeys = ["criado_em", "produto_nome", "categoria_nome", "tipo", "quantidade", "usuario_nome", "motivo"];

      const totalEntradas = estoqueReportData.totais?.total_entradas || 0;
      const totalSaidas = estoqueReportData.totais?.total_saidas || 0;
      const totalAjustes = estoqueReportData.totais?.total_ajustes || 0;
      const totalRegs = estoqueReportData.totais?.total_movimentacoes || 0;

      kpis = [
        { 
          label: "Entradas no Período", 
          value: formatStockQuantity(totalEntradas),
          icon: TrendingUp, 
          color: "text-emerald-500", 
          bg: "bg-emerald-50",
          tooltip: "Soma das quantidades de todos os produtos que deram entrada no estoque durante o período selecionado." 
        },
        { 
          label: "Saídas no Período", 
          value: formatStockQuantity(totalSaidas),
          icon: TrendingDown, 
          color: "text-rose-500", 
          bg: "bg-rose-50",
          tooltip: "Soma das quantidades de todos os produtos que saíram do estoque (por venda, perda, consumo, etc.) no período." 
        },
        { 
          label: "Ajustes de Estoque", 
          value: formatStockQuantity(totalAjustes),
          icon: Sliders, 
          color: "text-amber-500", 
          bg: "bg-amber-50",
          tooltip: "Soma das quantidades absolutas de ajustes manuais de estoque realizados no período." 
        },
        { 
          label: "Total Movimentações", 
          value: totalRegs, 
          icon: ArrowUpDown, 
          color: "text-blue-500", 
          bg: "bg-blue-50",
          tooltip: "Contagem total de registros de movimentações (entradas, saídas ou ajustes) ocorridos no período." 
        }
      ];

      headers = [
        { label: "Data/Hora", key: "criado_em" },
        { label: "Produto", key: "produto_nome" },
        { label: "Categoria", key: "categoria_nome" },
        { label: "Tipo", key: "tipo" },
        { label: "Quantidade", key: "quantidade" },
        { label: "Responsável", key: "usuario_nome" },
        { label: "Motivo", key: "motivo" }
      ];

      rowRenderer = (item) => {
        let typeBadge = "";
        let IconComponent = null;
        if (item.tipo === "entrada") {
          typeBadge = "bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/20 dark:text-emerald-400 dark:border-emerald-900/30";
          IconComponent = TrendingUp;
        } else if (item.tipo === "saida") {
          typeBadge = "bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/20 dark:text-rose-400 dark:border-rose-900/30";
          IconComponent = TrendingDown;
        } else if (item.tipo === "ajuste") {
          typeBadge = "bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/20 dark:text-amber-400 dark:border-amber-900/30";
          IconComponent = Sliders;
        } else {
          typeBadge = "bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950/20 dark:text-blue-400 dark:border-blue-900/30";
          IconComponent = Clock;
        }
        return (
          <>
            <td className="px-4 py-2.5 text-zinc-700 dark:text-zinc-350">{formatAgendaDateTime(item.criado_em)}</td>
            <td className="px-4 py-2.5 font-medium text-zinc-850 dark:text-zinc-100">{item.produto_nome}</td>
            <td className="px-4 py-2.5 text-zinc-550">{item.categoria_nome || "-"}</td>
            <td className="px-4 py-2.5">
              <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold capitalize ${typeBadge}`}>
                {IconComponent && <IconComponent className="w-3 h-3 shrink-0" />}
                {item.tipo}
              </span>
            </td>
            <td className="px-4 py-2.5 font-semibold text-zinc-700 dark:text-zinc-350">{formatReportQuantidade(item.quantidade, item)}</td>
            <td className="px-4 py-2.5 text-zinc-650 dark:text-zinc-350">{item.usuario_nome || "Sistema"}</td>
            <td className="px-4 py-2.5 text-zinc-550 text-xs italic max-w-xs truncate" title={item.motivo}>{item.motivo || "-"}</td>
          </>
        );
      };
    }
    else if (tabName === "estoque_abaixo_minimo") {
      dataList = estoqueReportData.produtos || [];
      exportTitle = "Abaixo do Estoque Mínimo";
      exportHeaders = ["Produto", "Categoria", "Estoque Físico", "Unidade", "Estoque Mínimo", "Diferença"];
      exportKeys = ["produto_nome", "categoria_nome", "quantidade_estoque", "unidade_medida", "estoque_minimo", "diferenca"];

      const totalCriticos = estoqueReportData.totais?.total_produtos || 0;

      kpis = [
        { label: "Itens Abaixo do Mínimo", value: totalCriticos, icon: AlertTriangle, color: "text-rose-500", bg: "bg-rose-50" }
      ];

      headers = [
        { label: "Produto", key: "produto_nome" },
        { label: "Categoria", key: "categoria_nome" },
        { label: "Estoque Físico", key: "quantidade_estoque" },
        { label: "Estoque Mínimo", key: "estoque_minimo" },
        { label: "Diferença", key: "diferenca" }
      ];

      rowRenderer = (item) => {
        const diff = (item.estoque_minimo || 0) - (item.quantidade_estoque || 0);
        const baixo = item.quantidade_estoque < item.estoque_minimo;
        const proximo = item.quantidade_estoque >= item.estoque_minimo && item.quantidade_estoque <= item.estoque_minimo * 1.2;
        const pct = item.estoque_minimo > 0 ? (item.quantidade_estoque / item.estoque_minimo) * 100 : 100;

        let statusColor = "bg-emerald-500";
        let statusTextColor = "text-emerald-600 dark:text-emerald-400";
        let statusText = "SAUDÁVEL";

        if (baixo) {
          statusColor = "bg-rose-500";
          statusTextColor = "text-rose-500 dark:text-rose-400";
          statusText = "ABAIXO DO MÍNIMO";
        } else if (proximo && item.estoque_minimo > 0) {
          statusColor = "bg-amber-500";
          statusTextColor = "text-amber-600 dark:text-amber-400";
          statusText = "PRÓXIMO AO MÍNIMO";
        }

        return (
          <>
            <td className="px-4 py-2.5 font-medium text-zinc-850 dark:text-zinc-100">{item.produto_nome}</td>
            <td className="px-4 py-2.5 text-zinc-500">{item.categoria_nome || "-"}</td>
            <td className="px-4 py-2.5 align-middle">
              <Tooltip>
                <TooltipTrigger asChild>
                  <button 
                    type="button"
                    title={`${pct.toFixed(0)}% do mínimo de segurança (${formatReportQuantidade(item.quantidade_estoque, item)} de ${formatReportQuantidade(item.estoque_minimo, item)})`}
                    className="w-full max-w-[120px] space-y-1.5 cursor-help text-left focus:outline-none focus:ring-0 block"
                  >
                    <div className="w-full bg-zinc-100 dark:bg-zinc-800 rounded-full h-1.5 overflow-hidden">
                      <div 
                        className={`h-full rounded-full transition-all ${statusColor}`}
                        style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                      />
                    </div>
                    <div className="flex justify-between items-center text-[9px] font-bold">
                      <span className={statusTextColor}>
                        {statusText}
                      </span>
                      <span className="text-zinc-500 font-mono font-bold">{formatReportQuantidade(item.quantidade_estoque, item)}</span>
                    </div>
                  </button>
                </TooltipTrigger>
                <TooltipContent className="bg-zinc-900 text-white text-xs p-2 rounded-lg border border-zinc-800 shadow-md">
                  {pct.toFixed(0)}% do mínimo de segurança ({formatReportQuantidade(item.quantidade_estoque, item)} de {formatReportQuantidade(item.estoque_minimo, item)})
                </TooltipContent>
              </Tooltip>
            </td>
            <td className="px-4 py-2.5 text-zinc-500">{formatReportQuantidade(item.estoque_minimo, item)}</td>
            <td className="px-4 py-2.5 text-rose-700 dark:text-rose-400 font-bold bg-rose-50/50 dark:bg-rose-950/20">-{formatReportQuantidade(diff, item)}</td>
          </>
        );
      };
    }
    else if (tabName === "estoque_sem_estoque") {
      dataList = estoqueReportData.produtos || [];
      exportTitle = "Sem Estoque (Zerados)";
      exportHeaders = ["Produto", "Categoria", "Último Custo", "Preço Venda"];
      exportKeys = ["produto_nome", "categoria_nome", "custo_unitario", "preco_venda"];

      const totalZerados = estoqueReportData.totais?.total_sem_estoque || 0;

      kpis = [
        { label: "Itens Zerados ou Negativos", value: totalZerados, icon: AlertCircle, color: "text-rose-600", bg: "bg-rose-50" }
      ];

      headers = [
        { label: "Produto", key: "produto_nome" },
        { label: "Categoria", key: "categoria_nome" },
        { label: "Último Custo", key: "custo_unitario" },
        { label: "Preço Venda", key: "preco_venda" }
      ];

      rowRenderer = (item) => {
        return (
          <>
            <td className="px-4 py-2.5 font-medium text-zinc-850 dark:text-zinc-100">{item.produto_nome}</td>
            <td className="px-4 py-2.5 text-zinc-500">{item.categoria_nome || "-"}</td>
            <td className="px-4 py-2.5 text-zinc-700 dark:text-zinc-350">{fmtBRL(item.custo_unitario)}</td>
            <td className="px-4 py-2.5 text-zinc-700 dark:text-zinc-350 font-semibold">{fmtBRL(item.preco_venda)}</td>
          </>
        );
      };
    }
    else if (tabName === "estoque_valorizacao") {
      dataList = estoqueReportData.produtos || [];
      exportTitle = "Valorização do Estoque";
      exportHeaders = ["Produto", "Categoria", "Qtd Estoque", "Unidade", "Custo Unitário", "Custo Total", "Preço Venda Unitário", "Preço Venda Total", "Margem Potencial"];
      exportKeys = ["produto_nome", "categoria_nome", "quantidade_estoque", "unidade_medida", "custo_unitario", "valor_total_custo", "preco_venda", "valor_total_venda", "margem_potencial"];

      const totalCusto = estoqueReportData.totais?.total_custo || 0;
      const totalVenda = estoqueReportData.totais?.total_venda || 0;
      const margemPotencial = estoqueReportData.totais?.margem_potencial || 0;

      kpis = [
        { label: "Valor de Custo Geral", value: fmtBRL(totalCusto), icon: Coins, color: "text-amber-500", bg: "bg-amber-50" },
        { label: "Valor de Venda Potencial", value: fmtBRL(totalVenda), icon: TrendingUp, color: "text-emerald-500", bg: "bg-emerald-50" },
        { label: "Lucro Bruto Potencial", value: fmtBRL(margemPotencial), icon: Banknote, color: "text-indigo-500", bg: "bg-indigo-50" }
      ];

      headers = [
        { label: "Produto", key: "produto_nome" },
        { label: "Categoria", key: "categoria_nome" },
        { label: "Qtd Estoque", key: "quantidade_estoque" },
        { label: "Custo Unitário", key: "custo_unitario" },
        { label: "Custo Total", key: "valor_total_custo" },
        { label: "Venda Unitária", key: "preco_venda" },
        { label: "Venda Total", key: "valor_total_venda" },
        { label: "Lucro Potencial", key: "margem_potencial" }
      ];

      rowRenderer = (item) => {
        return (
          <>
            <td className="px-4 py-2.5 font-medium text-zinc-850 dark:text-zinc-100">{item.produto_nome}</td>
            <td className="px-4 py-2.5 text-zinc-500">{item.categoria_nome || "-"}</td>
            <td className="px-4 py-2.5 text-zinc-700 dark:text-zinc-350">{formatReportQuantidade(item.quantidade_estoque, item)}</td>
            <td className="px-4 py-2.5 text-zinc-700 dark:text-zinc-350">{fmtBRL(item.custo_unitario)}</td>
            <td className="px-4 py-2.5 text-zinc-700 dark:text-zinc-350 font-semibold">{fmtBRL(item.valor_total_custo)}</td>
            <td className="px-4 py-2.5 text-zinc-700 dark:text-zinc-350">{fmtBRL(item.preco_venda)}</td>
            <td className="px-4 py-2.5 text-zinc-700 dark:text-zinc-350 font-semibold">{fmtBRL(item.valor_total_venda)}</td>
            <td className="px-4 py-2.5 text-emerald-600 dark:text-emerald-400 font-bold bg-emerald-50/30 dark:bg-emerald-950/20">{fmtBRL(item.margem_potencial)}</td>
          </>
        );
      };
    }
    else if (tabName === "estoque_consumo_insumos") {
      const grouped = {};
      (estoqueReportData.consumos || []).forEach(item => {
        const key = item.produto_id || item.produto_nome;
        if (!grouped[key]) {
          grouped[key] = {
            produto_id: item.produto_id,
            produto_nome: item.produto_nome,
            categoria_nome: item.categoria_nome,
            quantidade: 0,
            unidade_medida: item.unidade_medida,
            unidade_medida_insumo: item.unidade_medida_insumo,
            quantidade_por_embalagem: item.quantidade_por_embalagem,
            quantidade_por_unidade: item.quantidade_por_unidade,
            custo_unitario: 0,
            custo_total: 0,
            valor_total_custo: 0,
            launches: []
          };
        }
        grouped[key].quantidade += Number(item.quantidade || 0);
        grouped[key].custo_total += Number(item.custo_total || item.valor_total_custo || 0);
        grouped[key].valor_total_custo += Number(item.custo_total || item.valor_total_custo || 0);
        grouped[key].launches.push(item);
      });

      // Calculate weighted average unit cost for each grouped product
      Object.values(grouped).forEach(g => {
        g.custo_unitario = g.quantidade > 0 ? (g.custo_total / g.quantidade) : 0;
      });

      dataList = Object.values(grouped);
      exportTitle = "Consumo de Insumos";
      exportHeaders = ["Insumo/Produto", "Categoria", "Qtd Consumida", "Unidade", "Custo Unitário", "Custo Total"];
      exportKeys = ["produto_nome", "categoria_nome", "quantidade", "unidade_medida", "custo_unitario", "valor_total_custo"];

      const totalCusto = estoqueReportData.totais?.total_custo || 0;
      const totalQtd = estoqueReportData.totais?.total_quantidade || 0;

      kpis = [
        { 
          label: "Custo Total Consumido", 
          value: fmtBRL(totalCusto), 
          icon: Flame, 
          color: "text-orange-500", 
          bg: "bg-orange-50",
          tooltip: "Soma do custo dos insumos/produtos utilizados em todos os agendamentos concluídos no período."
        },
        { 
          label: "Qtd de Itens Consumidos", 
          value: formatStockQuantity(totalQtd),
          icon: Package, 
          color: "text-blue-500", 
          bg: "bg-blue-50",
          tooltip: "Soma das quantidades físicas de insumos consumidos em todos os agendamentos concluídos no período."
        }
      ];

      headers = [
        { label: "Insumo/Produto", key: "produto_nome" },
        { label: "Categoria", key: "categoria_nome" },
        { label: "Qtd Consumida", key: "quantidade" },
        { label: "Custo Unitário Médio", key: "custo_unitario" },
        { label: "Custo Total", key: "valor_total_custo" },
        { label: "Ações", key: "actions" }
      ];

      rowRenderer = (item) => {
        return (
          <>
            <td className="px-4 py-2.5 font-medium text-zinc-850 dark:text-zinc-100">{item.produto_nome}</td>
            <td className="px-4 py-2.5 text-zinc-500">{item.categoria_nome || "-"}</td>
            <td className="px-4 py-2.5 text-zinc-700 dark:text-zinc-350 font-semibold">{formatReportQuantidade(item.quantidade, item)}</td>
            <td className="px-4 py-2.5 text-zinc-700 dark:text-zinc-350">{fmtBRL(item.custo_unitario)}</td>
            <td className="px-4 py-2.5 text-zinc-700 dark:text-zinc-350 font-bold">{fmtBRL(item.valor_total_custo)}</td>
            <td className="px-4 py-2.5 text-zinc-500 no-print">
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    className="p-1 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg transition-colors text-zinc-550 dark:text-zinc-400"
                    title="Clique para visualizar detalhes"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleShowConsumoDetail(item);
                    }}
                  >
                    <Eye className="w-4 h-4 text-[#84A59D]" />
                  </button>
                </TooltipTrigger>
                <TooltipContent className="bg-zinc-900 text-white text-xs p-2 rounded border border-zinc-850">
                  Clique para visualizar detalhes
                </TooltipContent>
              </Tooltip>
            </td>
          </>
        );
      };
    }
    else if (tabName === "estoque_mais_movimentados") {
      dataList = estoqueReportData.produtos || [];
      exportTitle = "Mais Movimentados";
      exportHeaders = ["Produto", "Categoria", "Entradas", "Saídas", "Ajustes", "Total Fluxo"];
      exportKeys = ["produto_nome", "categoria_nome", "entradas_qty", "saidas_qty", "ajustes_qty", "total_qty"];

      const totalFluxo = estoqueReportData.totais?.total_movimentado || 0;

      kpis = [
        { label: "Fluxo Total de Estoque", value: formatStockQuantity(totalFluxo), icon: Zap, color: "text-yellow-500", bg: "bg-yellow-50" }
      ];

      headers = [
        { label: "Produto", key: "produto_nome" },
        { label: "Categoria", key: "categoria_nome" },
        { label: "Entradas", key: "entradas_qty" },
        { label: "Saídas", key: "saidas_qty" },
        { label: "Ajustes", key: "ajustes_qty" },
        { label: "Total Fluxo", key: "total_qty" }
      ];

      rowRenderer = (item) => {
        return (
          <>
            <td className="px-4 py-2.5 font-medium text-zinc-850 dark:text-zinc-100">{item.produto_nome}</td>
            <td className="px-4 py-2.5 text-zinc-500">{item.categoria_nome || "-"}</td>
            <td className="px-4 py-2.5 text-emerald-600 font-semibold">+{formatStockQuantity(item.entradas_qty)}</td>
            <td className="px-4 py-2.5 text-rose-600 font-semibold">-{formatStockQuantity(item.saidas_qty)}</td>
            <td className="px-4 py-2.5 text-amber-600">{formatStockQuantity(item.ajustes_qty)}</td>
            <td className="px-4 py-2.5 text-zinc-800 dark:text-zinc-200 font-bold bg-zinc-100/50">{formatStockQuantity(item.total_qty)}</td>
          </>
        );
      };
    }
    else if (tabName === "estoque_sem_movimentacao") {
      dataList = estoqueReportData.produtos || [];
      exportTitle = "Sem Movimentação (Giro Lento)";
      exportHeaders = ["Produto", "Categoria", "Estoque Atual", "Unidade", "Dias Sem Giro", "Último Movimento"];
      exportKeys = ["produto_nome", "categoria_nome", "quantidade_estoque", "unidade_medida", "dias_sem_movimentacao", "data_ultima_movimentacao"];

      const totalParados = estoqueReportData.totais?.total_produtos || 0;
      const totalValorParado = estoqueReportData.totais?.total_valor_custo || 0;

      kpis = [
        { label: "Produtos Sem Giro", value: totalParados, icon: Calendar, color: "text-blue-500", bg: "bg-blue-50" },
        { label: "Custo Financeiro Parado", value: fmtBRL(totalValorParado), icon: Coins, color: "text-rose-500", bg: "bg-rose-50" }
      ];

      headers = [
        { label: "Produto", key: "produto_nome" },
        { label: "Categoria", key: "categoria_nome" },
        { label: "Estoque Atual", key: "quantidade_estoque" },
        { label: "Dias Sem Giro", key: "dias_sem_movimentacao" },
        { label: "Último Movimento", key: "data_ultima_movimentacao" }
      ];

      rowRenderer = (item) => {
        return (
          <>
            <td className="px-4 py-2.5 font-medium text-zinc-850 dark:text-zinc-100">{item.produto_nome}</td>
            <td className="px-4 py-2.5 text-zinc-500">{item.categoria_nome || "-"}</td>
            <td className="px-4 py-2.5 text-zinc-700 dark:text-zinc-350">{formatReportQuantidade(item.quantidade_estoque, item)}</td>
            <td className="px-4 py-2.5 text-rose-600 font-bold bg-rose-50/20">{item.dias_sem_movimentacao} dias</td>
            <td className="px-4 py-2.5 text-zinc-500">{item.data_ultima_movimentacao ? formatAgendaDate(item.data_ultima_movimentacao) : "Nunca"}</td>
          </>
        );
      };
    }
    else if (tabName === "estoque_historico_ajustes") {
      dataList = estoqueReportData.ajustes || [];
      exportTitle = "Histórico de Ajustes Manuais";
      exportHeaders = ["Data/Hora", "Produto", "Categoria", "Qtd Anterior", "Qtd Ajustada", "Qtd Atual", "Motivo/Justificativa", "Usuário"];
      exportKeys = ["criado_em", "produto_nome", "categoria_nome", "quantidade_anterior", "quantidade_ajustada", "quantidade_atual", "motivo", "usuario_nome"];

      const totalAjustes = estoqueReportData.totais?.total_ajustes || 0;

      kpis = [
        { label: "Correções Manuais", value: totalAjustes, icon: Sliders, color: "text-amber-500", bg: "bg-amber-50" }
      ];

      headers = [
        { label: "Data/Hora", key: "criado_em" },
        { label: "Produto", key: "produto_nome" },
        { label: "Categoria", key: "categoria_nome" },
        { label: "Qtd Anterior", key: "quantidade_anterior" },
        { label: "Qtd Ajustada", key: "quantidade_ajustada" },
        { label: "Qtd Atual", key: "quantidade_atual" },
        { label: "Motivo/Justificativa", key: "motivo" },
        { label: "Usuário", key: "usuario_nome" }
      ];

      rowRenderer = (item) => {
        const isPositivo = item.quantidade_ajustada > 0;
        return (
          <>
            <td className="px-4 py-2.5 text-zinc-700 dark:text-zinc-350">{formatAgendaDateTime(item.criado_em)}</td>
            <td className="px-4 py-2.5 font-medium text-zinc-850 dark:text-zinc-100">{item.produto_nome}</td>
            <td className="px-4 py-2.5 text-zinc-550">{item.categoria_nome || "-"}</td>
            <td className="px-4 py-2.5 text-zinc-500">{formatReportQuantidade(item.quantidade_anterior, item)}</td>
            <td className={`px-4 py-2.5 font-bold ${isPositivo ? 'text-emerald-600' : 'text-rose-600'}`}>
              {isPositivo ? "+" : ""}{formatReportQuantidade(item.quantidade_ajustada, item)}
            </td>
            <td className="px-4 py-2.5 font-semibold text-zinc-700 dark:text-zinc-350">{formatReportQuantidade(item.quantidade_atual, item)}</td>
            <td className="px-4 py-2.5 text-zinc-500 text-xs italic max-w-xs truncate" title={item.motivo}>{item.motivo || "-"}</td>
            <td className="px-4 py-2.5 text-zinc-750 font-medium">{item.usuario_nome || "Desconhecido"}</td>
          </>
        );
      };
    }
    else if (tabName === "estoque_inventario") {
      dataList = estoqueReportData.produtos || [];
      exportTitle = "Conferência de Inventário";
      exportHeaders = ["Produto", "Categoria", "Unidade", "Qtd Sistema"];
      exportKeys = ["produto_nome", "categoria_nome", "unidade_medida", "quantidade_estoque"];

      const totalItens = estoqueReportData.totais?.total_itens || 0;
      const totalCusto = estoqueReportData.totais?.total_custo || 0;

      kpis = [
        { label: "Itens para Contagem", value: totalItens, icon: ClipboardList, color: "text-blue-500", bg: "bg-blue-50" },
        { label: "Valor de Custo Estimado", value: fmtBRL(totalCusto), icon: Coins, color: "text-amber-500", bg: "bg-amber-50" }
      ];

      headers = [
        { label: "Produto", key: "produto_nome" },
        { label: "Categoria", key: "categoria_nome" },
        { label: "Qtd Sistema", key: "quantidade_estoque" },
        { label: "Qtd Física (Contagem)", key: "contagem_fisica" },
        { label: "Diferença", key: "diferenca" }
      ];

      rowRenderer = (item) => {
        return (
          <>
            <td className="px-4 py-2.5 font-medium text-zinc-850 dark:text-zinc-100">{item.produto_nome}</td>
            <td className="px-4 py-2.5 text-zinc-500">{item.categoria_nome || "-"}</td>
            <td className="px-4 py-2.5 text-zinc-700 dark:text-zinc-350 font-semibold">{formatReportQuantidade(item.quantidade_estoque, item)}</td>
            <td className="px-4 py-2.5 border-l border-r border-zinc-200 bg-zinc-50/50 w-36"></td>
            <td className="px-4 py-2.5 bg-zinc-50/50 w-28"></td>
          </>
        );
      };
    }
    else if (tabName === "estoque_perdas_quebras") {
      dataList = estoqueReportData.perdas || [];
      exportTitle = "Perdas e Quebras";
      exportHeaders = ["Data/Hora", "Produto", "Categoria", "Qtd Perdida", "Unidade", "Custo Unitário", "Valor Total", "Motivo", "Responsável"];
      exportKeys = ["criado_em", "produto_nome", "categoria_nome", "quantidade", "unidade_medida", "custo_unitario", "valor_total", "motivo", "usuario_nome"];

      const totalQtdPerdas = estoqueReportData.totais?.total_quantidade || 0;
      const totalValorPerdas = estoqueReportData.totais?.total_valor || 0;

      kpis = [
        { label: "Qtd Itens Perdidos", value: formatStockQuantity(totalQtdPerdas), icon: TrendingDown, color: "text-rose-500", bg: "bg-rose-50" },
        { label: "Prejuízo Financeiro Total", value: fmtBRL(totalValorPerdas), icon: Coins, color: "text-rose-600", bg: "bg-rose-50" }
      ];

      headers = [
        { label: "Data/Hora", key: "criado_em" },
        { label: "Produto", key: "produto_nome" },
        { label: "Categoria", key: "categoria_nome" },
        { label: "Qtd Perdida", key: "quantidade" },
        { label: "Custo Unitário", key: "custo_unitario" },
        { label: "Valor Total", key: "valor_total" },
        { label: "Motivo", key: "motivo" },
        { label: "Responsável", key: "usuario_nome" }
      ];

      rowRenderer = (item) => {
        return (
          <>
            <td className="px-4 py-2.5 text-zinc-700 dark:text-zinc-350">{formatAgendaDateTime(item.criado_em)}</td>
            <td className="px-4 py-2.5 font-medium text-zinc-850 dark:text-zinc-100">{item.produto_nome}</td>
            <td className="px-4 py-2.5 text-zinc-555">{item.categoria_nome || "-"}</td>
            <td className="px-4 py-2.5 text-rose-600 font-semibold">{formatReportQuantidade(item.quantidade, item)}</td>
            <td className="px-4 py-2.5 text-zinc-700 dark:text-zinc-350">{fmtBRL(item.custo_unitario)}</td>
            <td className="px-4 py-2.5 text-rose-700 font-bold">{fmtBRL(item.valor_total)}</td>
            <td className="px-4 py-2.5 text-zinc-555 text-xs italic">{item.motivo || "-"}</td>
            <td className="px-4 py-2.5 text-zinc-700 font-medium">{item.usuario_nome || "Desconhecido"}</td>
          </>
        );
      };
    }
    else if (tabName === "estoque_entradas") {
      dataList = estoqueReportData.entradas || [];
      exportTitle = "Entradas de Produtos";
      exportHeaders = ["Data de emissão da NF", "Data de entrada", "Gerou conta a pagar", "Data Registro", "NF", "Série", "Fornecedor", "CPF/CNPJ", "Responsável", "Qtd Itens", "Valor Total (R$)", "Observações"];
      exportKeys = ["data_emissao", "data_entrada", "conta_pagar_texto", "criado_em", "numero_nota", "serie_nota", "fornecedor_nome", "fornecedor_cpf_cnpj", "usuario_nome", "itens_count", "valor_total", "observacoes"];
    }
    else if (tabName === "estoque_variacao_preco") {
      dataList = estoqueReportData.registros || [];
      exportTitle = "Variação de Preço de Produtos";
      exportHeaders = ["Produto", "Fornecedor", "Data Entrada", "Nota Fiscal", "Qtd Recebida", "Custo Unitário", "Último Custo", "Variação (R$)", "Variação (%)", "Tendência"];
      exportKeys = ["produto_nome", "fornecedor_nome", "data_entrada", "numero_nota", "quantidade", "custo_unitario", "ultimo_custo_unitario", "variacao_valor", "variacao_percentual", "tendencia"];

      const resumo = estoqueReportData.resumo || {};

      kpis = [
        { label: "Registros Analisados", value: resumo.total_registros || 0, icon: Package, color: "text-blue-500", bg: "bg-blue-50" },
        { label: "Aumentos de Custo", value: resumo.qtd_aumento || 0, icon: TrendingUp, color: "text-rose-600", bg: "bg-rose-50" },
        { label: "Reduções de Custo", value: resumo.qtd_reducao || 0, icon: TrendingDown, color: "text-emerald-600", bg: "bg-emerald-50" },
        { label: "Variação Média", value: `${(resumo.variacao_media_percentual || 0) > 0 ? '+' : ''}${(resumo.variacao_media_percentual || 0).toFixed(2)}%`, icon: Coins, color: (resumo.variacao_media_percentual || 0) > 0 ? "text-rose-600" : "text-emerald-600", bg: (resumo.variacao_media_percentual || 0) > 0 ? "bg-rose-50" : "bg-emerald-50" }
      ];

      headers = [
        { label: "Produto", key: "produto_nome" },
        { label: "Fornecedor", key: "fornecedor_nome" },
        { label: "Data Entrada", key: "data_entrada" },
        { label: "Nota / Série", key: "numero_nota" },
        { label: "Qtd Recebida", key: "quantidade" },
        { label: "Custo Unitário Atual", key: "custo_unitario" },
        { label: "Último Custo", key: "ultimo_custo_unitario" },
        { label: "Variação (R$ / %)", key: "variacao_valor" }
      ];

      rowRenderer = (item) => {
        const isAumento = item.tendencia === 'aumento';
        const isReducao = item.tendencia === 'reducao';
        const isMantido = item.tendencia === 'mantido';
        const isInicial = item.tendencia === 'inicial';

        return (
          <>
            <td className="px-4 py-2.5 font-medium text-zinc-850 dark:text-zinc-100">
              {item.produto_nome}
            </td>
            <td className="px-4 py-2.5 text-zinc-600 dark:text-zinc-300">
              {item.fornecedor_nome || "Fornecedor não informado"}
            </td>
            <td className="px-4 py-2.5 text-zinc-500 font-mono">
              {item.data_entrada ? formatAgendaDate(item.data_entrada) : "—"}
            </td>
            <td className="px-4 py-2.5 text-zinc-500 font-mono">
              {item.numero_nota ? `${item.numero_nota}${item.serie_nota ? ` / ${item.serie_nota}` : ''}` : "Sem NF"}
            </td>
            <td className="px-4 py-2.5 text-zinc-700 dark:text-zinc-300 font-mono font-semibold">
              {formatReportQuantidade(item.quantidade, item)}
            </td>
            <td className="px-4 py-2.5 text-zinc-800 dark:text-zinc-100 font-mono font-bold">
              {fmtBRL(item.custo_unitario)}
            </td>
            <td className="px-4 py-2.5 text-zinc-500 font-mono">
              {item.ultimo_custo_unitario !== null ? fmtBRL(item.ultimo_custo_unitario) : "— (1ª Entrada)"}
            </td>
            <td className="px-4 py-2.5 font-mono text-xs">
              {isInicial ? (
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950/30 dark:text-blue-400">
                  1ª Entrada
                </span>
              ) : isMantido ? (
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-zinc-100 text-zinc-600 border border-zinc-200 dark:bg-zinc-800 dark:text-zinc-400">
                  Sem alteração (R$ 0,00)
                </span>
              ) : isAumento ? (
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/30 dark:text-rose-400 flex items-center gap-1 w-fit">
                  <TrendingUp className="w-3 h-3 text-rose-600" />
                  +{fmtBRL(item.variacao_valor)} (+{(item.variacao_percentual || 0).toFixed(2)}%)
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-400 flex items-center gap-1 w-fit">
                  <TrendingDown className="w-3 h-3 text-emerald-600" />
                  {fmtBRL(item.variacao_valor)} ({(item.variacao_percentual || 0).toFixed(2)}%)
                </span>
              )}
            </td>
          </>
        );
      };
    }

    const entradas = tabName === "estoque_entradas";
    if (entradas) dataList = dataList.map(nota => ({
      ...nota, fornecedor_cpf_cnpj: documentoEntrada(nota.fornecedor_cpf_cnpj), itens_count: nota.itens.length,
      conta_pagar_texto: nota.gerou_conta_pagar == null ? "—" : nota.gerou_conta_pagar ? "Sim" : "Não"
    }));
    const filteredList = dataList.filter(item => {
      if (entradas) {
        const query = normalizeReportSearch(searchEstoqueQuery);
        const documento = query.replace(/[\s./-]/g, "");
        if (documento && item.fornecedor_cpf_cnpj.toLowerCase().replace(/[\s./-]/g, "").includes(documento)) return true;
        return !query || [item.fornecedor_nome, item.numero_nota, item.serie_nota, item.usuario_nome, item.observacoes,
          ...item.itens.map(it => it.produto_nome)].some(text => normalizeReportSearch(String(text ?? "")).includes(query));
      }
      if (!searchEstoqueQuery) return true;
      const query = searchEstoqueQuery.toLowerCase();
      
      const prodName = (item.produto_nome || item.nome || "").toLowerCase();
      const catName = (item.categoria_nome || item.categoria || "").toLowerCase();
      const user = (item.usuario_nome || "").toLowerCase();
      const mot = (item.motivo || item.observacoes || "").toLowerCase();
      const forn = (item.fornecedor_nome || "").toLowerCase();
      const nf = (item.numero_nota || "").toLowerCase();
      const itemProds = (item.itens || []).map(i => (i.produto_nome || "").toLowerCase()).join(" ");

      return prodName.includes(query) || catName.includes(query) || user.includes(query) || mot.includes(query) || forn.includes(query) || nf.includes(query) || itemProds.includes(query);
    });

    const sortedList = [...filteredList].sort((a, b) => {
      if (!sortEstoqueField) return 0;
      let valA = a[sortEstoqueField];
      let valB = b[sortEstoqueField];

      if (entradas && (typeof valA === "string" || typeof valB === "string")) {
        const order = String(valA ?? "").localeCompare(String(valB ?? ""), "pt-BR", { numeric: true, sensitivity: "base" });
        return sortEstoqueDirection === "asc" ? order : -order;
      }
      if (typeof valA === "string") {
        valA = valA.toLowerCase();
        valB = valB.toLowerCase();
        return sortEstoqueDirection === "asc" ? valA.localeCompare(valB) : valB.localeCompare(valA);
      }
      
      if (valA === undefined || valA === null) return 1;
      if (valB === undefined || valB === null) return -1;

      return sortEstoqueDirection === "asc" ? valA - valB : valB - valA;
    });

    const totalPages = Math.ceil(sortedList.length / REPORT_PAGE_SIZE);
    const activePage = Math.min(Math.max(1, estoquePage), Math.max(1, totalPages));
    const paginatedList = sortedList.slice((activePage - 1) * REPORT_PAGE_SIZE, activePage * REPORT_PAGE_SIZE);

    const handleSort = (field) => {
      if (sortEstoqueField === field) {
        setSortEstoqueDirection(sortEstoqueDirection === "asc" ? "desc" : "asc");
      } else {
        setSortEstoqueField(field);
        setSortEstoqueDirection("asc");
      }
      setEstoquePage(1);
    };

    return (
      <TooltipProvider delayDuration={150}>
        <div className={entradas ? "space-y-3 min-w-0" : "space-y-6"}>
        {entradas && <ResumoEntradas notas={sortedList} />}
        {kpis.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {kpis.map((kpi, idx) => {
              const IconComp = kpi.icon;
              return (
                <div key={idx} className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 shadow-sm flex items-center gap-4">
                  <div className={`p-3 rounded-lg ${kpi.bg || 'bg-zinc-50'} dark:bg-zinc-800`}>
                    <IconComp className={`w-5 h-5 ${kpi.color || 'text-zinc-500'}`} />
                  </div>
                  <div>
                    <div className="flex items-center gap-1">
                      <p className="text-[10px] uppercase font-bold text-zinc-450 tracking-wider">{kpi.label}</p>
                      {kpi.tooltip && (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <button 
                              type="button" 
                              title={kpi.tooltip}
                              className="cursor-help text-zinc-400 hover:text-zinc-650 inline-flex items-center focus:outline-none focus:ring-0"
                            >
                              <HelpCircle className="w-3.5 h-3.5 transition-colors" />
                            </button>
                          </TooltipTrigger>
                          <TooltipContent className="bg-zinc-900 text-white text-xs p-2.5 rounded-lg border border-zinc-800 shadow-md max-w-[220px] normal-case font-normal leading-relaxed">
                            {kpi.tooltip}
                          </TooltipContent>
                        </Tooltip>
                      )}
                    </div>
                    <p className="text-xl font-bold text-zinc-850 dark:text-zinc-55 mt-0.5">
                      {typeof kpi.value === 'number' 
                        ? kpi.value.toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 3 })
                        : kpi.value
                      }
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className={entradas ? "flex flex-wrap items-center justify-between gap-2 no-print" : "bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 no-print"}>
          <div className={entradas ? "relative flex-1 min-w-[12rem]" : "relative flex-1 max-w-md"}>
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-zinc-400" />
            <Input
              type="text"
              placeholder="Pesquisar neste relatório..."
              value={searchEstoqueQuery}
              onChange={(e) => {
                setSearchEstoqueQuery(e.target.value);
                setEstoquePage(1);
              }}
              className="pl-9 text-xs h-9 bg-zinc-50 dark:bg-zinc-950"
            />
          </div>

          {entradas && (
            <div className="flex flex-wrap gap-1 items-center">
              <select aria-label="Ordenar notas por" className="rounded-lg border bg-white dark:bg-zinc-900 text-xs h-9 px-2"
                value={sortEstoqueField || "data_entrada"} onChange={e => handleSort(e.target.value)}>
                <option value="data_entrada">Data de entrada</option>
                <option value="data_emissao">Emissão da NF</option>
                <option value="numero_nota">Número da NF</option>
                <option value="fornecedor_nome">Fornecedor</option>
                <option value="usuario_nome">Responsável</option>
                <option value="itens_count">Itens</option>
                <option value="valor_total">Valor total</option>
                <option value="observacoes">Observações</option>
              </select>
              <Button size="sm" variant="outline" onClick={() => handleSort(sortEstoqueField || "data_entrada")}>
                {!sortEstoqueField || sortEstoqueDirection === "desc" ? "↓ Decrescente" : "↑ Crescente"}
              </Button>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => window.print()}
              className="text-xs font-semibold h-9 rounded-lg border-zinc-200 flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" /> PDF / Imprimir
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleExport('xlsx', exportTitle, exportHeaders, exportKeys, sortedList)}
              className="text-xs font-semibold h-9 rounded-lg border-zinc-200 flex items-center gap-1.5 text-emerald-600 hover:text-emerald-700"
            >
              Excel
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleExport('csv', exportTitle, exportHeaders, exportKeys, sortedList)}
              className="text-xs font-semibold h-9 rounded-lg border-zinc-200 flex items-center gap-1.5 text-blue-600 hover:text-blue-700"
            >
              CSV
            </Button>
          </div>
        </div>

        {entradas ? (
          <NotasEntrada notas={paginatedList} todas={sortedList}
            parcial={generatedFilters?.filterEstoqueProduto !== "todos" ||
              (generatedFilters?.filterEstoqueCategorias.length > 0 && generatedFilters.filterEstoqueCategorias.length < categoriesList.length)} />
        ) : (
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-sm overflow-hidden">
          {selectedReport === "estoque_movimentacao" && (
            <div className="flex flex-wrap items-center gap-4 px-4 py-2.5 bg-zinc-50 dark:bg-zinc-950 border-b border-zinc-200 dark:border-zinc-800 text-[10px] font-bold text-zinc-450 dark:text-zinc-400 uppercase tracking-wider no-print">
              <span className="text-zinc-400">Legenda:</span>
              <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Entrada</span>
              <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-rose-500" /> Saída</span>
              <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Ajuste</span>
              <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-blue-500" /> Outros / Transf.</span>
            </div>
          )}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs min-w-[800px]">
              <thead>
                <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950">
                  {headers.map((h, idx) => (
                    <th
                      key={idx}
                      onClick={() => handleSort(h.key)}
                      className={`px-4 py-3 font-semibold text-zinc-650 dark:text-zinc-300 uppercase tracking-wider cursor-pointer hover:bg-zinc-100 dark:hover:bg-zinc-850 select-none ${
                        h.key === "contagem_fisica" || h.key === "diferenca" ? "pointer-events-none" : ""
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        {h.label}
                        {sortEstoqueField === h.key && (
                          <ArrowUpDown className="w-3 h-3 text-[#84A59D]" />
                        )}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-150 dark:divide-zinc-800">
                {sortedList.length === 0 ? (
                  <tr>
                    <td colSpan={headers.length} className="text-center p-8 text-zinc-400 italic">
                      Nenhum resultado encontrado com os filtros e busca aplicados.
                    </td>
                  </tr>
                ) : (
                  paginatedList.map((item, idx) => {
                    const isConsumo = tabName === "estoque_consumo_insumos";
                    return (
                      <tr 
                        key={idx} 
                        onClick={() => {
                          if (isConsumo) {
                            handleShowConsumoDetail(item);
                          }
                        }}
                        className={`hover:bg-zinc-50/50 dark:hover:bg-zinc-850/30 transition-colors ${
                          isConsumo ? "cursor-pointer" : ""
                        }`}
                        title={isConsumo ? "Clique para visualizar detalhes" : undefined}
                      >
                        {rowRenderer(item)}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
        )}
        {totalPages > 1 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 shadow-sm select-none no-print">
            <span className="text-xs text-zinc-500 dark:text-zinc-400 font-medium">
              Exibindo <span className="font-semibold text-zinc-800 dark:text-zinc-200">{Math.min(sortedList.length, (activePage - 1) * REPORT_PAGE_SIZE + 1)}</span> a{" "}
              <span className="font-semibold text-zinc-800 dark:text-zinc-200">{Math.min(sortedList.length, activePage * REPORT_PAGE_SIZE)}</span> de{" "}
              <span className="font-semibold text-zinc-800 dark:text-zinc-200">{sortedList.length}</span> registros
            </span>
            <div className="flex items-center gap-1.5 flex-wrap">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setEstoquePage(prev => Math.max(1, prev - 1))}
                disabled={activePage === 1}
                className="h-8 px-2.5 text-xs font-semibold gap-1 dark:border-zinc-800"
              >
                <ChevronLeft className="w-4 h-4" /> Anterior
              </Button>

              {(() => {
                const pages = [];
                const maxVisiblePages = 5;
                let startPage = Math.max(1, activePage - Math.floor(maxVisiblePages / 2));
                let endPage = Math.min(totalPages, startPage + maxVisiblePages - 1);

                if (endPage - startPage + 1 < maxVisiblePages) {
                  startPage = Math.max(1, endPage - maxVisiblePages + 1);
                }

                if (startPage > 1) {
                  pages.push(
                    <Button
                      key={1}
                      variant={activePage === 1 ? "default" : "outline"}
                      size="sm"
                      onClick={() => setEstoquePage(1)}
                      className={`h-8 w-8 text-xs font-bold ${activePage === 1 ? "bg-[#84A59D] hover:bg-[#6F9189] text-white border-[#84A59D]" : "dark:border-zinc-800 text-zinc-650 dark:text-zinc-300"}`}
                    >
                      1
                    </Button>
                  );
                  if (startPage > 2) {
                    pages.push(<span key="dots-start" className="text-zinc-400 dark:text-zinc-600 px-1 text-xs">...</span>);
                  }
                }

                for (let p = startPage; p <= endPage; p++) {
                  pages.push(
                    <Button
                      key={p}
                      variant={activePage === p ? "default" : "outline"}
                      size="sm"
                      onClick={() => setEstoquePage(p)}
                      className={`h-8 w-8 text-xs font-bold ${activePage === p ? "bg-[#84A59D] hover:bg-[#6F9189] text-white border-[#84A59D]" : "dark:border-zinc-800 text-zinc-650 dark:text-zinc-300"}`}
                    >
                      {p}
                    </Button>
                  );
                }

                if (endPage < totalPages) {
                  if (endPage < totalPages - 1) {
                    pages.push(<span key="dots-end" className="text-zinc-400 dark:text-zinc-600 px-1 text-xs">...</span>);
                  }
                  pages.push(
                    <Button
                      key={totalPages}
                      variant={activePage === totalPages ? "default" : "outline"}
                      size="sm"
                      onClick={() => setEstoquePage(totalPages)}
                      className={`h-8 w-8 text-xs font-bold ${activePage === totalPages ? "bg-[#84A59D] hover:bg-[#6F9189] text-white border-[#84A59D]" : "dark:border-zinc-800 text-zinc-650 dark:text-zinc-300"}`}
                    >
                      {totalPages}
                    </Button>
                  );
                }

                return pages;
              })()}

              <Button
                variant="outline"
                size="sm"
                onClick={() => setEstoquePage(prev => Math.min(totalPages, prev + 1))}
                disabled={activePage === totalPages}
                className="h-8 px-2.5 text-xs font-semibold gap-1 dark:border-zinc-800"
              >
                Próxima <ChevronRight className="w-4 h-4" />
              </Button>
            </div>
          </div>
        )}
      </div>
      </TooltipProvider>
    );
  };

  const renderCanceladosReport = () => {
    if (!cancelados) return <div className="text-zinc-400 p-8 text-center">Carregando...</div>;

    const filtered = cancelados.filter(item => {
      if (!searchReportQuery) return true;
      const q = searchReportQuery.toLowerCase();
      const client = (item.cliente_nome || "").toLowerCase();
      const motive = (item.cancelado_motivo || "").toLowerCase();
      const userCancel = (item.cancelado_por_nome || "").toLowerCase();
      
      let profsList = [];
      try {
        profsList = typeof item.profissionais === 'string' ? JSON.parse(item.profissionais) : (item.profissionais || []);
      } catch (e) {}
      const profs = profsList.map(p => p.nome || "").join(" ").toLowerCase();

      let servicesList = [];
      try {
        servicesList = typeof item.itens === 'string' ? JSON.parse(item.itens) : (item.itens || []);
      } catch (e) {}
      const services = servicesList.map(i => i.nome || "").join(" ").toLowerCase();

      return client.includes(q) || motive.includes(q) || userCancel.includes(q) || profs.includes(q) || services.includes(q);
    });

    return (
      <div className="space-y-6 print-area">
        {/* CSS de impressão self-contained premium */}
        <style dangerouslySetInnerHTML={{__html: `
          @media print {
            body {
              background-color: white !important;
              color: black !important;
              font-size: 11px !important;
            }
            .no-print {
              display: none !important;
            }
            .print-full-width {
              width: 100% !important;
              max-width: 100% !important;
              padding: 0 !important;
              margin: 0 !important;
              border: none !important;
              box-shadow: none !important;
            }
            .print-area {
              position: absolute;
              left: 0;
              top: 0;
              width: 100%;
            }
            th, td {
              padding: 6px 8px !important;
            }
          }
        `}} />

        {/* Header de Impressão (visível apenas na impressão) */}
        <div className="hidden print:block legacy-print-header border-b border-zinc-300 pb-4 mb-4">
          <div className="flex justify-between items-end">
            <div>
              {empresa?.nome_fantasia && (
                <div className="text-xs font-bold uppercase tracking-wider text-[#84A59D] mb-1">{empresa.nome_fantasia}</div>
              )}
              <h1 className="text-xl font-bold text-zinc-800">Relatório de Agendamentos Cancelados</h1>
              <p className="text-xs text-zinc-500 mt-1">
                Período selecionado: <b>{formatAgendaDate(from)}</b> até <b>{formatAgendaDate(to)}</b>
                {filterClienteCancelados !== 'todos' && (
                  <> | Cliente: <b>{clientesList.find(c => c.id === filterClienteCancelados)?.nome || '—'}</b></>
                )}
              </p>
            </div>
            <div className="text-right text-[10px] text-zinc-400 pb-1">
              Gerado em: {formatAgendaDateTime(new Date())}
            </div>
          </div>
        </div>

        {/* Controls Row (no-print) */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 no-print bg-zinc-50 dark:bg-zinc-950 p-4 rounded-xl border border-zinc-200 dark:border-zinc-800">
          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-zinc-400" />
            <Input
              placeholder="Pesquisar por cliente, profissional, serviço..."
              className="pl-9 text-xs"
              value={searchReportQuery}
              onChange={(e) => setSearchReportQuery(e.target.value)}
            />
          </div>
          <Button
            size="sm"
            variant="outline"
            className="flex items-center gap-2 text-xs"
            onClick={() => window.print()}
          >
            <Printer className="w-4 h-4" /> Imprimir Relatório
          </Button>
        </div>

        {/* Cards de Métricas Rápidas */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="bg-rose-50/50 dark:bg-rose-950/10 border border-rose-100 dark:border-rose-900/30 p-4 rounded-xl">
            <div className="text-xs font-semibold text-rose-800 dark:text-rose-400 uppercase tracking-wider">Total de Cancelamentos</div>
            <div className="text-2xl font-bold text-rose-900 dark:text-rose-300 mt-1">{filtered.length}</div>
          </div>
          <div className="bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-4 rounded-xl">
            <div className="text-xs font-semibold text-zinc-500 dark:text-zinc-450 uppercase tracking-wider">Período Selecionado</div>
            <div className="text-sm font-semibold text-zinc-800 dark:text-zinc-200 mt-2">{formatAgendaDate(from)} a {formatAgendaDate(to)}</div>
          </div>
        </div>

        {/* Tabela de Resultados */}
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden shadow-sm print-full-width">
          <div className="overflow-x-auto">
            <table className="mobile-record-table w-full text-left border-collapse text-xs min-w-[850px]">
              <thead>
                <tr className="bg-zinc-50/50 dark:bg-zinc-800/40 text-[10px] font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-400 border-b border-zinc-200 dark:border-zinc-800">
                  <th className="px-4 py-3">Data/Hora Agendado</th>
                  <th className="px-4 py-3">Cliente</th>
                  <th className="px-4 py-3">Profissional</th>
                  <th className="px-4 py-3">Serviço(s)</th>
                  <th className="px-4 py-3">Motivo do Cancelamento</th>
                  <th className="px-4 py-3">Responsável</th>
                  <th className="px-4 py-3">Data/Hora Cancelado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200/60 dark:divide-zinc-800/50 text-xs text-zinc-700 dark:text-zinc-300">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-zinc-400">Nenhum agendamento cancelado encontrado neste período.</td>
                  </tr>
                ) : (
                  filtered.map((item) => {
                    let profsList = [];
                    let servicesList = [];
                    try {
                      profsList = typeof item.profissionais === 'string' ? JSON.parse(item.profissionais) : (item.profissionais || []);
                    } catch (e) {}
                    try {
                      servicesList = typeof item.itens === 'string' ? JSON.parse(item.itens) : (item.itens || []);
                    } catch (e) {}

                    const profsStr = profsList.map(p => p.nome).filter(Boolean).join(", ") || "—";
                    const servsStr = servicesList.map(s => s.nome).filter(Boolean).join(", ") || "—";

                    return (
                      <tr key={item.id} className="hover:bg-zinc-50/50 dark:hover:bg-zinc-950/20">
                        <td data-label="Data/Hora Agendado" className="px-4 py-3 whitespace-nowrap">{formatAgendaDateTime(item.data_hora)}</td>
                        <td data-label="Cliente" className="px-4 py-3 font-semibold text-zinc-850 dark:text-zinc-200">{item.cliente_nome || "Consumidor"}</td>
                        <td data-label="Profissional" className="px-4 py-3">{profsStr}</td>
                        <td data-label="Serviço(s)" className="px-4 py-3">{servsStr}</td>
                        <td data-label="Motivo do Cancelamento" className="px-4 py-3 max-w-xs break-words italic text-zinc-600 dark:text-zinc-400">"{item.cancelado_motivo || "—"}"</td>
                        <td data-label="Responsável" className="px-4 py-3 whitespace-nowrap font-medium">{item.cancelado_por_nome || "—"}</td>
                        <td data-label="Data/Hora Cancelado" className="px-4 py-3 whitespace-nowrap">{formatAgendaDateTime(item.cancelado_em)}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  };

  const matchingReports = React.useMemo(() => {
    const query = normalizeReportSearch(searchReportQuery);
    return REPORTS_LIST.filter(report => canViewReport(user, report.id) &&
      (!query || normalizeReportSearch([report.title, report.category, report.description].join(" ")).includes(query)));
  }, [user, searchReportQuery]);

  if (selectedReport && !canViewReport(user, selectedReport)) return <PageLoadState error="Sem acesso a este relatório." />;
  if (loadingFilters) return (
    <div className="p-6">
      <Button variant="ghost" className="mb-3" onClick={() => setSelectedReport(null)}>
        <ArrowLeft className="mr-2 h-4 w-4" /> Voltar para Central de Relatórios
      </Button>
      <PageLoadState loading={!filtersFailed} error={filtersFailed ? "Não foi possível carregar os filtros do relatório." : ""}
        onRetry={() => { setFiltersFailed(false); setFilterAttempt(n => n + 1); }} />
    </div>
  );

  return (
    <div className="reports-print-root mobile-layout p-4 sm:p-6 lg:p-8 fade-in max-w-[1600px] mx-auto w-full overflow-x-hidden">
      {selectedReport !== "estoque_entradas" && <div className="no-print"><PageHeader overline="Análise" title="Relatórios" /></div>}

      <style>{`
        .report-print-header { display: none; }
        .analitico-vendas-print-pages { display: none; }
        .cartoes-transactions-print-table { display: none; }
        .comparativo-desempenho-report .text-zinc-400,
        .comparativo-desempenho-report .text-zinc-500,
        .comparativo-desempenho-report .text-zinc-600,
        .comparativo-filter-panel .text-zinc-400,
        .comparativo-filter-panel .text-zinc-500,
        .comparativo-filter-panel .text-zinc-600 { color: #3f3f46 !important; }
        .comparativo-desempenho-report [class~="text-[10px]"],
        .comparativo-desempenho-report [class~="text-[11px]"],
        .comparativo-filter-panel [class~="text-[10px]"],
        .comparativo-filter-panel [class~="text-[11px]"] { font-size: 12px !important; line-height: 1.4 !important; }
        .comparativo-desempenho-report .recharts-cartesian-axis-tick-value,
        .comparativo-desempenho-report .recharts-legend-item-text { fill: #3f3f46 !important; color: #3f3f46 !important; font-size: 12px !important; font-weight: 500 !important; }
        .dark .comparativo-desempenho-report .text-zinc-400,
        .dark .comparativo-desempenho-report .text-zinc-500,
        .dark .comparativo-desempenho-report .text-zinc-600,
        .dark .comparativo-filter-panel .text-zinc-400,
        .dark .comparativo-filter-panel .text-zinc-500,
        .dark .comparativo-filter-panel .text-zinc-600 { color: #d4d4d8 !important; }
        .dark .comparativo-desempenho-report .recharts-cartesian-axis-tick-value,
        .dark .comparativo-desempenho-report .recharts-legend-item-text { fill: #e4e4e7 !important; color: #e4e4e7 !important; }
        @media print {
          @page { size: A4 portrait; margin: 12mm 12mm 14mm; }
          html, body, #root { width: auto !important; height: auto !important; min-height: 0 !important; margin: 0 !important; overflow: visible !important; background: #fff !important; }
          body { color: #18181b !important; font: 8pt/1.35 Arial, sans-serif !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          body * { visibility: hidden !important; }
          .reports-print-root, .reports-print-root * { visibility: visible !important; }
          #root main, #root main > div, .reports-print-root { height: auto !important; min-height: 0 !important; max-height: none !important; overflow: visible !important; }
          .reports-print-root { position: absolute !important; inset: 0 auto auto 0 !important; width: 100% !important; max-width: none !important; margin: 0 !important; padding: 0 !important; background: #fff !important; animation: none !important; }
          .reports-print-root .no-print, .reports-print-root button, .reports-print-root input, .reports-print-root select, .reports-print-root textarea { display: none !important; }
          .reports-print-root button.report-sort-header { display: inline-flex !important; visibility: visible !important; color: inherit !important; cursor: default !important; pointer-events: none !important; }
          .reports-print-root th.text-right button.report-sort-header { margin-left: auto !important; }
          .reports-print-root th.text-center button.report-sort-header { margin-right: auto !important; margin-left: auto !important; }
          .reports-print-root .report-print-header { display: flex !important; }
          .reports-print-root .legacy-print-header { display: none !important; }
          .reports-print-root .print-area, .reports-print-root .print-full-width { position: static !important; inset: auto !important; width: 100% !important; max-width: none !important; margin: 0 !important; padding: 0 !important; border: 0 !important; border-radius: 0 !important; box-shadow: none !important; }
          .reports-print-root [class*="overflow-x-auto"], .reports-print-root [class*="overflow-y-auto"], .reports-print-root [class*="overflow-hidden"] { overflow: visible !important; max-height: none !important; }
          .reports-print-root svg { display: none !important; }
          .reports-print-root [class*="bg-white"] { background: #fff !important; }
          .reports-print-root [class*="dark:bg-"] { background-color: transparent !important; }
          .reports-print-root [class*="border-zinc-"] { border-color: #d4d4d8 !important; }
          .reports-print-root [class*="text-zinc-"] { color: #3f3f46 !important; }
          .reports-print-root [class*="text-[9px]"], .reports-print-root [class*="text-[10px]"], .reports-print-root [class*="text-[11px]"] { font-size: 7pt !important; line-height: 1.25 !important; }
          .reports-print-root .text-xs { font-size: 7.5pt !important; }
          .reports-print-root .text-sm { font-size: 8pt !important; }
          .reports-print-root h2, .reports-print-root h3, .reports-print-root h4 { color: #263b35 !important; break-after: avoid !important; page-break-after: avoid !important; }
          .reports-print-root [class*="bg-white"].rounded-xl, .reports-print-root [class*="bg-white"].rounded-2xl { border: 1px solid #e4e4e7 !important; border-radius: 2mm !important; box-shadow: none !important; }
          .reports-print-root a { color: inherit !important; text-decoration: none !important; }
          .reports-print-root table { width: 100% !important; min-width: 0 !important; max-width: 100% !important; table-layout: auto !important; border-collapse: collapse !important; font-size: 7.5pt !important; break-inside: auto !important; page-break-inside: auto !important; }
          .reports-print-root table > thead { display: table-header-group !important; position: static !important; break-inside: avoid !important; page-break-inside: avoid !important; }
          .reports-print-root table > thead > tr { display: table-row !important; break-inside: avoid !important; page-break-inside: avoid !important; }
          .reports-print-root table > thead > tr > th { display: table-cell !important; position: static !important; visibility: visible !important; }
          .reports-print-root table > tbody { display: table-row-group !important; }
          .reports-print-root tr { break-inside: avoid !important; page-break-inside: avoid !important; }
          .reports-print-root th, .reports-print-root td { padding: 4px 5px !important; border-color: #d4d4d8 !important; color: #27272a !important; white-space: normal !important; overflow-wrap: anywhere !important; }
          .reports-print-root th { background: #eef2f1 !important; color: #33413d !important; font-size: 7pt !important; }
          .reports-print-root button.report-sort-header { display: block !important; width: 100% !important; padding: 0 !important; text-align: inherit !important; white-space: normal !important; line-height: 1.15 !important; }
          .reports-print-root th.text-right button.report-sort-header { margin-left: 0 !important; text-align: right !important; }
          .reports-print-root th.text-center button.report-sort-header { margin-right: 0 !important; margin-left: 0 !important; text-align: center !important; }
          .reports-print-root tbody tr:nth-child(even) td { background-color: #fafafa !important; }
          .reports-print-root .grid[class*="grid-cols-"]:not(.dre-print-layout):not(.dre-overview) { grid-template-columns: repeat(4, minmax(0, 1fr)) !important; gap: 2mm !important; }
          .reports-print-root .grid[class*="grid-cols-"]:not(.dre-print-layout):not(.dre-overview) > [class*="rounded"] { padding: 2.5mm !important; border-radius: 1.5mm !important; box-shadow: none !important; }
          .reports-print-root .grid[class*="grid-cols-"]:not(.dre-print-layout):not(.dre-overview) [class*="text-2xl"],
          .reports-print-root .grid[class*="grid-cols-"]:not(.dre-print-layout):not(.dre-overview) [class*="text-3xl"] { font-size: 9pt !important; line-height: 1.15 !important; }
          .reports-print-root .grid[class*="grid-cols-"]:not(.dre-print-layout):not(.dre-overview) [class*="text-xl"] { font-size: 8.5pt !important; line-height: 1.15 !important; }
          .reports-print-root .grid[class*="grid-cols-"]:not(.dre-print-layout):not(.dre-overview) .font-display { margin-top: 1mm !important; }
          .reports-print-root .hidden.md\\:block { display: block !important; }
          .reports-print-root .md\\:hidden { display: none !important; }
          .reports-print-root .analitico-vendas-report table { table-layout: fixed !important; font-size: 5.8pt !important; }
          .reports-print-root .analitico-vendas-report .analitico-vendas-screen-table { display: none !important; }
          .reports-print-root .analitico-vendas-print-pages { display: block !important; }
          .reports-print-root .analitico-venda-print-page { break-inside: avoid !important; page-break-inside: avoid !important; }
          .reports-print-root .analitico-venda-print-page + .analitico-venda-print-page { break-before: page !important; page-break-before: always !important; }
          .reports-print-root .analitico-venda-print-page table { break-inside: auto !important; page-break-inside: auto !important; }
          .reports-print-root .analitico-vendas-report th, .reports-print-root .analitico-vendas-report td { padding: 2.2px 2px !important; vertical-align: middle !important; line-height: 1.15 !important; }
          .reports-print-root .analitico-vendas-report th:nth-child(1), .reports-print-root .analitico-vendas-report td:nth-child(1) { width: 5% !important; }
          .reports-print-root .analitico-vendas-report th:nth-child(2), .reports-print-root .analitico-vendas-report td:nth-child(2) { width: 8% !important; }
          .reports-print-root .analitico-vendas-report th:nth-child(3), .reports-print-root .analitico-vendas-report td:nth-child(3) { width: 12% !important; }
          .reports-print-root .analitico-vendas-report th:nth-child(4), .reports-print-root .analitico-vendas-report td:nth-child(4) { width: 11% !important; }
          .reports-print-root .analitico-vendas-report th:nth-child(5), .reports-print-root .analitico-vendas-report td:nth-child(5),
          .reports-print-root .analitico-vendas-report th:nth-child(6), .reports-print-root .analitico-vendas-report td:nth-child(6) { width: 8% !important; }
          .reports-print-root .analitico-vendas-report th:nth-child(7), .reports-print-root .analitico-vendas-report td:nth-child(7) { width: 9% !important; }
          .reports-print-root .analitico-vendas-report th:nth-child(8), .reports-print-root .analitico-vendas-report td:nth-child(8) { width: 7% !important; }
          .reports-print-root .analitico-vendas-report th:nth-child(9), .reports-print-root .analitico-vendas-report td:nth-child(9) { width: 8% !important; }
          .reports-print-root .analitico-vendas-report th:nth-child(10), .reports-print-root .analitico-vendas-report td:nth-child(10) { width: 7% !important; }
          .reports-print-root .analitico-vendas-report th:nth-child(11), .reports-print-root .analitico-vendas-report td:nth-child(11) { width: 11% !important; }
          .reports-print-root .analitico-vendas-report th:nth-child(12), .reports-print-root .analitico-vendas-report td:nth-child(12) { width: 6% !important; }
          .reports-print-root .analitico-vendas-report td:nth-child(n+5) { text-align: right !important; white-space: nowrap !important; overflow-wrap: normal !important; }
          .reports-print-root .analitico-vendas-report th:nth-child(n+5) { text-align: right !important; }
          .reports-print-root .analitico-vendas-report th:nth-child(12), .reports-print-root .analitico-vendas-report td:nth-child(12) { text-align: center !important; }
          .reports-print-root .analitico-vendas-report td.truncate { max-width: none !important; overflow: visible !important; text-overflow: clip !important; white-space: normal !important; }
          .reports-print-root .cartoes-transactions-screen-table { display: none !important; }
          .reports-print-root .cartoes-transactions-print-table { display: block !important; }
          .reports-print-root .cartoes-transactions-print-table table { table-layout: fixed !important; font-size: 6pt !important; }
          .reports-print-root .cartoes-transactions-print-table th,
          .reports-print-root .cartoes-transactions-print-table td { padding: 2.5px 2px !important; vertical-align: middle !important; line-height: 1.15 !important; }
          .reports-print-root .cartoes-transactions-print-table th:nth-child(1), .reports-print-root .cartoes-transactions-print-table td:nth-child(1) { width: 10% !important; }
          .reports-print-root .cartoes-transactions-print-table th:nth-child(2), .reports-print-root .cartoes-transactions-print-table td:nth-child(2) { width: 8% !important; }
          .reports-print-root .cartoes-transactions-print-table th:nth-child(3), .reports-print-root .cartoes-transactions-print-table td:nth-child(3) { width: 8% !important; }
          .reports-print-root .cartoes-transactions-print-table th:nth-child(4), .reports-print-root .cartoes-transactions-print-table td:nth-child(4) { width: 10% !important; }
          .reports-print-root .cartoes-transactions-print-table th:nth-child(5), .reports-print-root .cartoes-transactions-print-table td:nth-child(5) { width: 13% !important; }
          .reports-print-root .cartoes-transactions-print-table th:nth-child(6), .reports-print-root .cartoes-transactions-print-table td:nth-child(6) { width: 8% !important; }
          .reports-print-root .cartoes-transactions-print-table th:nth-child(7), .reports-print-root .cartoes-transactions-print-table td:nth-child(7) { width: 9% !important; }
          .reports-print-root .cartoes-transactions-print-table th:nth-child(8), .reports-print-root .cartoes-transactions-print-table td:nth-child(8) { width: 8% !important; }
          .reports-print-root .cartoes-transactions-print-table th:nth-child(9), .reports-print-root .cartoes-transactions-print-table td:nth-child(9) { width: 9% !important; }
          .reports-print-root .cartoes-transactions-print-table th:nth-child(10), .reports-print-root .cartoes-transactions-print-table td:nth-child(10) { width: 17% !important; }
          .reports-print-root .cartoes-transactions-print-table td:nth-child(n+7):nth-child(-n+9),
          .reports-print-root .cartoes-transactions-print-table th:nth-child(n+7):nth-child(-n+9) { text-align: right !important; white-space: nowrap !important; overflow-wrap: normal !important; }
          .reports-print-root .rentabilidade-servicos-report table { table-layout: fixed !important; font-size: 7pt !important; }
          .reports-print-root .rentabilidade-servicos-report th, .reports-print-root .rentabilidade-servicos-report td { padding: 3px 4px !important; vertical-align: middle !important; line-height: 1.2 !important; }
          .reports-print-root .rentabilidade-servicos-report th:nth-child(1), .reports-print-root .rentabilidade-servicos-report td:nth-child(1) { width: 20% !important; }
          .reports-print-root .rentabilidade-servicos-report th:nth-child(2), .reports-print-root .rentabilidade-servicos-report td:nth-child(2) { width: 8% !important; }
          .reports-print-root .rentabilidade-servicos-report th:nth-child(n+3):nth-child(-n+6), .reports-print-root .rentabilidade-servicos-report td:nth-child(n+3):nth-child(-n+6) { width: 12% !important; }
          .reports-print-root .rentabilidade-servicos-report th:nth-child(7), .reports-print-root .rentabilidade-servicos-report td:nth-child(7) { width: 14% !important; }
          .reports-print-root .rentabilidade-servicos-report th:nth-child(8), .reports-print-root .rentabilidade-servicos-report td:nth-child(8) { width: 10% !important; }
          .reports-print-root .rentabilidade-servicos-report td:nth-child(n+3):nth-child(-n+7) { text-align: right !important; white-space: nowrap !important; overflow-wrap: normal !important; }
          .reports-print-root .rentabilidade-servicos-report th:nth-child(n+3):nth-child(-n+7) { text-align: right !important; }
          .reports-print-root .rentabilidade-servicos-report td:nth-child(1) { overflow-wrap: anywhere !important; }
          .reports-print-root .print-compact-grid { grid-template-columns: repeat(4, minmax(0, 1fr)) !important; gap: 6px !important; }
          .reports-print-root .dre-overview { display: grid !important; grid-template-columns: repeat(3, minmax(0, 1fr)) !important; gap: 3mm !important; margin-bottom: 4mm !important; }
          .reports-print-root .dre-overview > div { padding: 3mm !important; border: 1px solid #d4d4d8 !important; border-radius: 2mm !important; box-shadow: none !important; }
          .reports-print-root .dre-overview [class*="text-xl"], .reports-print-root .dre-overview [class*="text-2xl"], .reports-print-root .dre-overview [class*="text-3xl"] { font-size: 12pt !important; line-height: 1.2 !important; }
          .reports-print-root .dre-print-layout { display: block !important; }
          .reports-print-root .dre-print-layout > * { width: 100% !important; max-width: none !important; margin: 0 0 4mm !important; padding: 4mm !important; }
          .reports-print-root .dre-print-layout h3 { font-size: 12pt !important; }
          .reports-print-root .dre-print-layout [class*="text-2xl"] { font-size: 11pt !important; }
          .reports-print-root .dre-print-layout [class*="text-xl"] { font-size: 9pt !important; }
          .reports-print-root .dre-print-layout .space-y-4 > :not([hidden]) ~ :not([hidden]) { margin-top: 1mm !important; }
          .reports-print-root .report-print-header { align-items: center; justify-content: space-between; gap: 16px; margin: 0 0 7mm !important; padding: 0 0 4mm !important; border-bottom: 1.5px solid #84a59d; color: #18181b !important; }
          .reports-print-root .report-print-brand { display: flex; align-items: center; gap: 12px; min-width: 0; }
          .reports-print-root .report-print-logo { max-width: 38mm; max-height: 16mm; object-fit: contain; }
          .reports-print-root .report-print-title { margin: 0; font-size: 18pt; line-height: 1.15; font-weight: 700; color: #263b35 !important; }
          .reports-print-root .report-print-company { margin-bottom: 2mm; color: #53756b !important; font-size: 8pt; font-weight: 700; text-transform: uppercase; letter-spacing: .08em; }
          .reports-print-root .report-print-meta { flex: 0 0 auto; text-align: right; color: #52525b !important; font-size: 7.5pt; }
          .reports-print-root .report-print-meta p { margin: 1mm 0; }
          .reports-print-root .rounded-xl, .reports-print-root .rounded-2xl { border-radius: 2mm !important; }
          .reports-print-root .shadow-sm, .reports-print-root .shadow, .reports-print-root .shadow-md { box-shadow: none !important; }
          .reports-print-root .sticky { position: static !important; }
          .reports-print-root .break-inside-avoid { break-inside: avoid !important; page-break-inside: avoid !important; }
        }
      `}</style>

      {selectedReport && isGenerated && (
        <div className="report-print-header">
          <div className="report-print-brand">
            {empresa?.logomarca && <img className="report-print-logo" src={empresa.logomarca} alt="" />}
            <div>
              {empresa?.nome_fantasia && <p className="report-print-company">{empresa.nome_fantasia}</p>}
              <h1 className="report-print-title">{REPORTS_LIST.find(report => report.id === selectedReport)?.title || "Relatório"}</h1>
            </div>
          </div>
          <div className="report-print-meta">
            {selectedReport === "comparativo_desempenho" ? (
              <>
                <p><strong>Período atual:</strong> {formatAgendaDate(generatedFilters?.comparativoAtualInicio || comparativoAtualInicio)} a {formatAgendaDate(generatedFilters?.comparativoAtualFim || comparativoAtualFim)}</p>
                <p><strong>Período anterior:</strong> {formatAgendaDate(generatedFilters?.comparativoAnteriorInicio || comparativoAnteriorInicio)} a {formatAgendaDate(generatedFilters?.comparativoAnteriorFim || comparativoAnteriorFim)}</p>
              </>
            ) : mensal ? (
              <p><strong>Meses:</strong> {generatedFilters?.meses?.length ? generatedFilters.meses.map(nomeMes).join(", ") : `Todos os meses (${(generatedFilters?.from || from).slice(0, 4)})`}</p>
            ) : (
              <p><strong>Período:</strong> {formatAgendaDate(generatedFilters?.from || from)} a {formatAgendaDate(generatedFilters?.to || to)}</p>
            )}
            {selectedReport === "estoque_entradas" && generatedFilters?.numeroNotaEntrada &&
              <p>NF {generatedFilters.numeroNotaEntrada}</p>}
            <p><strong>Emitido:</strong> {formatAgendaDateTime(new Date())}</p>
            {user?.name && <p><strong>Responsável:</strong> {user.name}</p>}
          </div>
        </div>
      )}

      {!selectedReport ? (
        <div className="space-y-5">
          {/* Search bar */}
          <div className="relative max-w-md w-full no-print">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-zinc-400" />
            <Input
              type="text"
              placeholder="Buscar relatório por nome ou finalidade..."
              value={searchReportQuery}
              onChange={(e) => setSearchReportQuery(e.target.value)}
              className="pl-9 bg-white border-zinc-200"
            />
          </div>

          {!matchingReports.length && (
            <div role="status" className="rounded-xl border border-dashed p-6 text-center text-sm text-zinc-500">
              Nenhum relatório encontrado.
              {searchReportQuery && <Button type="button" variant="ghost" size="sm" onClick={() => setSearchReportQuery("")}>Limpar busca</Button>}
            </div>
          )}

          {/* Categorized Groups */}
          {["Financeiro", "Vendas", "Rentabilidade", "Estoque"].map((cat) => {
            const filtered = matchingReports.filter(report => report.category === cat);

            if (filtered.length === 0) return null;

            return (
              <div key={cat} className="space-y-2.5">
                <h2 className="text-xs uppercase font-bold text-zinc-500 dark:text-zinc-400 tracking-wider">
                  {cat}
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {filtered.map((report) => {
                    const IconComponent = report.icon;
                    return (
                      <button
                        key={report.id}
                        type="button"
                        onClick={() => handleSelectReport(report.id)}
                        className="group flex items-start gap-3 rounded-xl border border-zinc-200 bg-white p-3.5 text-left shadow-sm transition hover:border-[#84A59D] hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#84A59D] dark:border-zinc-800 dark:bg-zinc-900"
                      >
                        <span className={"flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border " + report.badgeColor}>
                          <IconComponent aria-hidden="true" className={"h-4 w-4 " + report.iconColor} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center justify-between gap-1.5">
                            <span role="heading" aria-level={3} className="font-display text-sm font-semibold leading-5 text-zinc-800 dark:text-zinc-100 group-hover:text-[#456957] dark:group-hover:text-[#B8D6C7]">
                              {report.title}
                            </span>
                            <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-zinc-400 group-hover:text-[#456957]" />
                          </span>
                          <span className="mt-1 block text-xs leading-4 text-zinc-500 dark:text-zinc-400">{report.description}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="relative">
          {/* Sticky Header Container */}
          <div className={tab === "estoque_entradas" ? "cabecalho-entradas no-print" : "sticky top-0 pt-3 sm:pt-4 pb-2 z-30 bg-zinc-50/95 dark:bg-zinc-950/95 backdrop-blur-md border-b border-zinc-200/80 dark:border-zinc-800/80 mb-4 sm:mb-6 no-print -mx-3 sm:-mx-6 px-3 sm:px-6"}>
            {/* Back Navigation Bar */}
          <div className="flex items-center justify-between mb-3 sm:mb-6 border-b border-zinc-200 dark:border-zinc-800 pb-3 sm:pb-4 no-print">
            <button
              onClick={() => { setSelectedReport(null); setIsGenerated(false); setGeneratedFilters(null); }}
              className="flex items-center gap-2 text-zinc-500 dark:text-zinc-400 hover:text-zinc-850 dark:hover:text-zinc-200 transition-colors font-semibold text-xs sm:text-sm"
            >
              <ArrowLeft className="w-4 h-4" /> Voltar para Central de Relatórios
            </button>
            <span className="text-[10px] uppercase font-bold tracking-wider text-zinc-400 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800 px-2.5 py-1 rounded-full">
              {REPORTS_LIST.find(r => r.id === selectedReport)?.category}
            </span>
          </div>

          <div className="mb-3 sm:mb-6 flex flex-col md:flex-row md:items-center md:justify-between gap-2 sm:gap-4">
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-xl sm:text-3xl font-bold font-display text-zinc-850 dark:text-zinc-100">
                  {REPORTS_LIST.find(r => r.id === selectedReport)?.title}
                </h1>
                <Dialog open={helpOpen} onOpenChange={setHelpOpen}>
                  <DialogTrigger asChild>
                    <button
                      className="text-zinc-400 hover:text-[#84A59D] transition-colors p-1 rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800 focus:outline-none"
                      title="Ajuda e Documentação do Relatório"
                      data-testid="btn-ajuda-relatorio"
                    >
                      <HelpCircle className="w-5 h-5 sm:w-5.5 sm:h-5.5" />
                    </button>
                  </DialogTrigger>
                  <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-4 sm:p-6 rounded-xl shadow-xl">
                    <DialogHeader>
                      <DialogTitle className="flex items-center gap-2 text-lg sm:text-xl font-bold font-display text-zinc-850 dark:text-zinc-100">
                        <HelpCircle className="w-5 h-5 text-[#84A59D]" />
                        Ajuda Contextual: {REPORTS_LIST.find(r => r.id === selectedReport)?.title}
                      </DialogTitle>
                    </DialogHeader>
                    <div className="mt-4 border-t border-zinc-100 dark:border-zinc-800 pt-4">
                      {renderHelpContent(selectedReport, isGenerated && !loadingReport && !reportError ? comparativoDesempenho : null)}
                    </div>
                  </DialogContent>
                </Dialog>
              </div>
              <p hidden={tab === "estoque_entradas" && isGenerated} className="text-xs text-zinc-500 mt-1 max-w-3xl">
                {REPORTS_LIST.find(r => r.id === selectedReport)?.description}
              </p>
            </div>
          </div>

          {/* Filters Card */}
          <div className={`bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3.5 sm:p-5 mb-4 sm:mb-6 shadow-sm no-print ${selectedReport === "comparativo_desempenho" ? "comparativo-filter-panel" : ""}`}>
            <div 
              role={tab === "estoque_entradas" ? "button" : undefined}
              tabIndex={tab === "estoque_entradas" ? 0 : undefined}
              aria-expanded={tab === "estoque_entradas" ? mobileFiltersOpen : undefined}
              onKeyDown={e => {
                if (tab === "estoque_entradas" && ["Enter", " "].includes(e.key)) {
                  e.preventDefault();
                  setMobileFiltersOpen(open => !open);
                }
              }}
              onClick={() => setMobileFiltersOpen(!mobileFiltersOpen)}
              className={`flex items-center justify-between cursor-pointer ${tab === "estoque_entradas" ? "" : "md:cursor-default"}`}
            >
              <div className="flex items-center gap-2 text-[#3A4F4A] dark:text-[#A8C3BC] font-semibold text-xs">
                <Filter className="w-4 h-4 text-[#84A59D]" />
                <span>{tab === "estoque_entradas" && isGenerated && !mobileFiltersOpen
                  ? (hasChanges ? "Filtros alterados · Gere novamente" : "Filtros")
                  : "Filtros do Relatório"}</span>
                {tab === "estoque_entradas" && !mobileFiltersOpen && generatedFilters?.numeroNotaEntrada &&
                  <span className="[overflow-wrap:anywhere]">NF {generatedFilters.numeroNotaEntrada}</span>}
                {isGenerated && !mobileFiltersOpen && (
                  <span className="text-[11px] font-normal text-zinc-500 dark:text-zinc-400 ml-1.5 truncate max-w-[160px] sm:max-w-none">
                    {tab === "estoque_entradas" && generatedFilters
                      ? `${formatAgendaDate(generatedFilters.from)} a ${formatAgendaDate(generatedFilters.to)}`
                      : tab === "comparativo_desempenho"
                      ? `(${formatAgendaDate(comparativoAtualInicio)}–${formatAgendaDate(comparativoAtualFim)} vs ${formatAgendaDate(comparativoAnteriorInicio)}–${formatAgendaDate(comparativoAnteriorFim)})`
                      : mensal
                        ? `(${meses.length ? meses.map(nomeMes).join(", ") : "Todos os meses"})`
                        : `(${from ? formatAgendaDate(from) : "-"} a ${to ? formatAgendaDate(to) : "-"})`}
                  </span>
                )}
              </div>
              <div className={`flex items-center gap-1.5 ${tab === "estoque_entradas" ? "" : "md:hidden"}`}>
                <span className="text-[11px] font-semibold text-[#84A59D]">
                  {mobileFiltersOpen ? "Ocultar" : "Editar Filtros"}
                </span>
                <ChevronRight className={`w-4 h-4 text-zinc-400 transition-transform duration-200 ${mobileFiltersOpen ? "rotate-90" : ""}`} />
              </div>
            </div>

            <div className={`${mobileFiltersOpen ? "block" : tab === "estoque_entradas" ? "hidden" : "hidden md:block"} mt-3 pt-3 border-t border-zinc-100 dark:border-zinc-800`}>
              {tab === "comparativo_desempenho" ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                    <div className="rounded-xl border border-[#D8E5DF] bg-[#F8FBF9] p-3.5 dark:border-zinc-800 dark:bg-zinc-950/40 sm:p-4">
                      <p className="mb-3 text-xs font-bold uppercase tracking-wider text-[#49675B] dark:text-[#B8D6C7]">Período atual</p>
                      <div className="grid grid-cols-2 gap-3">
                        <div><Label className="text-[10px] uppercase font-bold text-zinc-500 tracking-wider">Data inicial</Label><Input type="date" value={comparativoAtualInicio} onChange={(e) => setComparativoAtualInicio(e.target.value)} className="mt-1 h-10 w-full text-xs" /></div>
                        <div><Label className="text-[10px] uppercase font-bold text-zinc-500 tracking-wider">Data final</Label><Input type="date" value={comparativoAtualFim} onChange={(e) => setComparativoAtualFim(e.target.value)} className="mt-1 h-10 w-full text-xs" /></div>
                      </div>
                    </div>
                    <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/40 sm:p-4">
                      <p className="mb-3 text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300">Período anterior</p>
                      <div className="grid grid-cols-2 gap-3">
                        <div><Label className="text-[10px] uppercase font-bold text-zinc-500 tracking-wider">Data inicial</Label><Input type="date" value={comparativoAnteriorInicio} onChange={(e) => setComparativoAnteriorInicio(e.target.value)} className="mt-1 h-10 w-full text-xs" /></div>
                        <div><Label className="text-[10px] uppercase font-bold text-zinc-500 tracking-wider">Data final</Label><Input type="date" value={comparativoAnteriorFim} onChange={(e) => setComparativoAnteriorFim(e.target.value)} className="mt-1 h-10 w-full text-xs" /></div>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button type="button" variant="outline" size="sm" className="h-8 text-[11px]" onClick={() => { setComparativoAnteriorInicio(shiftDateByMonths(comparativoAtualInicio, -1)); setComparativoAnteriorFim(shiftDateByMonths(comparativoAtualFim, -1)); }}>Mesmo intervalo do mês anterior</Button>
                        <Button type="button" variant="outline" size="sm" className="h-8 text-[11px]" onClick={() => { setComparativoAnteriorInicio(shiftDateByMonths(comparativoAtualInicio, -12)); setComparativoAnteriorFim(shiftDateByMonths(comparativoAtualFim, -12)); }}>Mesmo intervalo do ano anterior</Button>
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <Label className="text-[10px] uppercase font-bold text-zinc-500 tracking-wider">Tipo de receita</Label>
                      <Select value={comparativoTipo} onValueChange={(value) => { setComparativoTipo(value); setComparativoDrilldown({ tipo: "", id: "", label: "" }); }}>
                        <SelectTrigger className="mt-1 h-10 bg-white text-xs dark:bg-zinc-900"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="todos">Todos</SelectItem>
                          <SelectItem value="servicos">Apenas serviços</SelectItem>
                          <SelectItem value="produtos">Apenas produtos</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label className="text-[10px] uppercase font-bold text-zinc-500 tracking-wider">Profissional / vendedor</Label>
                      <SearchableSelect
                        placeholder="Todos os profissionais"
                        searchPlaceholder="Pesquisar colaborador..."
                        options={[{ value: "todos", label: "Todos os profissionais" }, ...colaboradores.map((item) => ({ value: item.id, label: item.nome }))]}
                        value={comparativoColaborador}
                        onValueChange={setComparativoColaborador}
                      />
                    </div>
                  </div>
                </div>
              ) : mensal ? (
                <div className="space-y-2">
                  <Label className="text-xs uppercase font-bold text-zinc-500 tracking-wider">Meses</Label>
                  <div role="group" aria-label="Meses" className="flex flex-wrap gap-1.5 max-h-48 overflow-y-auto">
                    {["", ...opcoesMes].map((mes) => {
                      const ativo = mes ? meses.includes(mes) : !meses.length;
                      return (
                        <Button key={mes || "todos"} type="button" variant="outline" size="sm" aria-pressed={ativo}
                          className={"h-9 px-3 text-xs " + (ativo ? "bg-[#456957] border-[#456957] text-white hover:bg-[#365443] hover:text-white dark:bg-[#456957]" : "")}
                          onClick={() => setMeses(atual => !mes ? [] : atual.includes(mes) ? atual.filter(m => m !== mes) : [...atual, mes].sort())}>
                          {mes ? nomeMes(mes) : "Todos"}
                        </Button>
                      );
                    })}
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">Selecione um ou mais meses, ou deixe em Todos para exibir todo o ano.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4">
                  <div>
                    <Label className="text-[10px] sm:text-xs uppercase font-bold text-zinc-450 tracking-wider">De</Label>
                    <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-full h-9 text-xs" data-testid="rep-from" />
                  </div>
                  <div>
                    <Label className="text-[10px] sm:text-xs uppercase font-bold text-zinc-450 tracking-wider">Até</Label>
                    <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-full h-9 text-xs" data-testid="rep-to" />
                  </div>
                  <div className="sm:col-span-2 md:col-span-1">
                    <Label className="text-[10px] sm:text-xs uppercase font-bold text-zinc-450 tracking-wider">Atalhos de Período</Label>
                    <PresetButtons onPick={(a, b) => { setFrom(a); setTo(b); }} />
                  </div>
                </div>
              )}

            {/* Specific Filters Row */}
            {tab === "caixa" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-4 border-t border-zinc-100 dark:border-zinc-800 pt-4">
                <div>
                  <Label className="text-[10px] uppercase font-bold text-zinc-450 tracking-wider">Recebido por</Label>
                  <SearchableSelect
                    placeholder="Todos os usuários"
                    searchPlaceholder="Pesquisar usuário..."
                    options={[
                      { value: "todos", label: "Todos os usuários" },
                      ...(caixa?.usuarios_recebimento || []).map((u) => ({ value: u.id, label: u.nome }))
                    ]}
                    value={filterCaixaRecebedor}
                    onValueChange={setFilterCaixaRecebedor}
                  />
                </div>
                <div>
                  <Label className="text-[10px] uppercase font-bold text-zinc-450 tracking-wider">Profissional</Label>
                  <SearchableSelect
                    placeholder="Todos os profissionais"
                    searchPlaceholder="Pesquisar profissional..."
                    options={[
                      { value: "todos", label: "Todos os profissionais" },
                      ...colaboradores.map((c) => ({ value: c.id, label: c.nome }))
                    ]}
                    value={colaboradorId}
                    onValueChange={setColaboradorId}
                  />
                </div>
                <div>
                  <Label className="text-[10px] uppercase font-bold text-zinc-450 tracking-wider">Forma de pagamento</Label>
                  <SearchableSelect
                    placeholder="Todas as formas"
                    searchPlaceholder="Pesquisar forma de pagamento..."
                    options={[
                      { value: "todos", label: "Todas as formas" },
                      ...getFilterPaymentOptions().map((option) => ({ value: option.v, label: option.l }))
                    ]}
                    value={filterCaixaForma}
                    onValueChange={setFilterCaixaForma}
                  />
                </div>
                <div>
                  <Label className="text-[10px] uppercase font-bold text-zinc-450 tracking-wider">Origem</Label>
                  <Select value={filterCaixaOrigem} onValueChange={setFilterCaixaOrigem}>
                    <SelectTrigger className="bg-white dark:bg-zinc-900 h-9 text-xs"><SelectValue placeholder="Todas" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="todos">Todas as origens</SelectItem>
                      <SelectItem value="servico">Serviços</SelectItem>
                      <SelectItem value="venda">Vendas de produtos</SelectItem>
                      <SelectItem value="outro">Sem vínculo</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="text-[10px] uppercase font-bold text-zinc-450 tracking-wider">Cliente</Label>
                  <SearchableSelect
                    placeholder="Todos os clientes"
                    searchPlaceholder="Pesquisar cliente..."
                    options={[{ value: "todos", label: "Todos os clientes" }, ...clientesList.map((c) => ({ value: c.id, label: c.nome }))]}
                    value={filterCaixaCliente}
                    onValueChange={setFilterCaixaCliente}
                  />
                </div>
                <div>
                  <Label className="text-[10px] uppercase font-bold text-zinc-450 tracking-wider">Status da operação</Label>
                  <Select value={filterCaixaStatus} onValueChange={setFilterCaixaStatus}>
                    <SelectTrigger className="bg-white dark:bg-zinc-900 h-9 text-xs"><SelectValue placeholder="Todos" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="todos">Todos os status</SelectItem>
                      <SelectItem value="concluido">Concluído</SelectItem>
                      <SelectItem value="agendado">Agendado</SelectItem>
                      <SelectItem value="pendente">Pendente</SelectItem>
                      <SelectItem value="cancelado">Cancelado</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <p className="sm:col-span-2 lg:col-span-3 text-[11px] text-zinc-500 dark:text-zinc-400">
                  O período usa a data do agendamento para serviços e a data da venda para produtos. A data do lançamento do pagamento aparece separadamente nos detalhes.
                </p>
              </div>
            )}

            {tab === "cartoes" && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-4 max-w-2xl">
                <div>
                  <Label className="text-[10px] uppercase font-bold text-zinc-450 tracking-wider">Adquirente</Label>
                  <Select value={filterCartaoAdquirente} onValueChange={setFilterCartaoAdquirente}>
                    <SelectTrigger className="bg-white dark:bg-zinc-900 h-9 text-xs border border-zinc-200 dark:border-zinc-800">
                      <SelectValue placeholder="Todas" />
                    </SelectTrigger>
                    <SelectContent className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-150">
                      <SelectItem value="todos">Todas as Adquirentes</SelectItem>
                      <SelectItem value="sem_adquirente">Sem Adquirente (Legado)</SelectItem>
                      {adquirentesList.map(adq => (
                        <SelectItem key={adq.id} value={adq.id}>{adq.descricao}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="text-[10px] uppercase font-bold text-zinc-450 tracking-wider">Tipo de Cartão</Label>
                  <Select value={filterCartaoTipo} onValueChange={setFilterCartaoTipo}>
                    <SelectTrigger className="bg-white dark:bg-zinc-900 h-9 text-xs border border-zinc-200 dark:border-zinc-800">
                      <SelectValue placeholder="Todos" />
                    </SelectTrigger>
                    <SelectContent className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-150">
                      <SelectItem value="todos">Todos os Tipos</SelectItem>
                      <SelectItem value="credito">Crédito</SelectItem>
                      <SelectItem value="debito">Débito</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="text-[10px] uppercase font-bold text-zinc-450 tracking-wider">Forma de Pagamento</Label>
                  <Select value={filterCartaoForma} onValueChange={setFilterCartaoForma}>
                    <SelectTrigger className="bg-white dark:bg-zinc-900 h-9 text-xs border border-zinc-200 dark:border-zinc-800">
                      <SelectValue placeholder="Todas" />
                    </SelectTrigger>
                    <SelectContent className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-150">
                      <SelectItem value="todos">Todas as Formas</SelectItem>
                      <SelectItem value="cartao_credito">Cartão Crédito (Padrão)</SelectItem>
                      <SelectItem value="cartao_debito">Cartão Débito (Padrão)</SelectItem>
                      {formasCartaoList.filter(f => f.adquirente_id !== null).map(f => (
                        <SelectItem key={f.forma_pagamento} value={f.forma_pagamento}>{f.descricao}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            )}

            {tab === "dre" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4 max-w-xl">
                <div>
                  <Label className="text-[10px] uppercase font-bold text-zinc-450 tracking-wider">Categoria</Label>
                  <Select value={filterDreCategory} onValueChange={setFilterDreCategory}>
                    <SelectTrigger className="bg-white h-9 text-xs">
                      <SelectValue placeholder="Todas" />
                    </SelectTrigger>
                    <SelectContent className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-150">
                      <SelectItem value="todos">Todas as Categorias</SelectItem>
                      {[
                        ...new Set([
                          "Salários", "Aluguel", "Luz", "Internet", "Produtos", "Água", "Marketing", "Juros", "Multas", "Devoluções", "Bônus", "Reembolsos", "Aluguel de espaço", "Venda de ativos", "Investimentos", "Outros",
                          ...categoriesList.map(c => c.nome)
                        ].filter(Boolean))
                      ].map(cat => (
                        <SelectItem key={cat} value={cat}>{cat}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="text-[10px] uppercase font-bold text-zinc-450 tracking-wider">Status Financeiro</Label>
                  <Select value={filterDreStatus} onValueChange={setFilterDreStatus}>
                    <SelectTrigger className="bg-white h-9 text-xs">
                      <SelectValue placeholder="Todos" />
                    </SelectTrigger>
                    <SelectContent className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-150">
                      <SelectItem value="todos">Todos os Status (Competência)</SelectItem>
                      <SelectItem value="pago">Pago / Recebido (recorte da competência)</SelectItem>
                      <SelectItem value="pendente">Contas pendentes (recorte)</SelectItem>
                      <SelectItem value="vencido">Contas vencidas (recorte)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            )}

            {tab === "produtos" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 mt-4 border-t border-zinc-100 pt-3">
                {/* Colaborador */}
                <div>
                  <Label className="text-[10px] uppercase font-bold text-zinc-450 tracking-wider">Colaborador</Label>
                  <SearchableSelect
                    placeholder="Todos os colaboradores"
                    searchPlaceholder="Pesquisar colaborador..."
                    options={[
                      { value: "todos", label: "Todos os colaboradores" },
                      ...colaboradores.map((c) => ({ value: c.id, label: c.nome }))
                    ]}
                    value={filterColaborador}
                    onValueChange={setFilterColaborador}
                  />
                </div>
                {/* Produto */}
                <div>
                  <Label className="text-[10px] uppercase font-bold text-zinc-450 tracking-wider">Produto</Label>
                  <SearchableSelect
                    placeholder="Todos os produtos"
                    searchPlaceholder="Pesquisar produto..."
                    options={[
                      { value: "todos", label: "Todos os produtos" },
                      ...produtosList.map((p) => ({ value: p.id, label: p.nome }))
                    ]}
                    value={filterProduto}
                    onValueChange={setFilterProduto}
                  />
                </div>
                {/* Categoria */}
                <div>
                  <Label className="text-[10px] uppercase font-bold text-zinc-450 tracking-wider">Categoria</Label>
                  <SearchableSelect
                    placeholder="Todas as categorias"
                    searchPlaceholder="Pesquisar categoria..."
                    options={[
                      { value: "todos", label: "Todas as categorias" },
                      ...[...new Set(produtosList.map(p => p.categoria).filter(Boolean))].map((cat) => ({
                        value: cat,
                        label: cat
                      }))
                    ]}
                    value={filterCategoria}
                    onValueChange={setFilterCategoria}
                  />
                </div>
                {/* Pagamento */}
                <div>
                  <Label className="text-[10px] uppercase font-bold text-zinc-450 tracking-wider">Pagamento</Label>
                  <Select value={filterFormaPagamento} onValueChange={setFilterFormaPagamento}>
                    <SelectTrigger className="bg-white h-9 text-xs">
                      <SelectValue placeholder="Todas" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="todos">Todas as formas</SelectItem>
                      {getFilterPaymentOptions().map((opt) => (
                        <SelectItem key={opt.v} value={opt.v}>{opt.l}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {/* Cliente */}
                <div>
                  <Label className="text-[10px] uppercase font-bold text-zinc-450 tracking-wider">Cliente</Label>
                  <SearchableSelect
                    placeholder="Todos os clientes"
                    searchPlaceholder="Pesquisar cliente..."
                    options={[
                      { value: "todos", label: "Todos os clientes" },
                      ...clientesList.map((c) => ({ value: c.id, label: c.nome }))
                    ]}
                    value={filterCliente}
                    onValueChange={setFilterCliente}
                  />
                </div>
                {/* Status */}
                <div>
                  <Label className="text-[10px] uppercase font-bold text-zinc-450 tracking-wider">Status</Label>
                  <Select value={filterStatus} onValueChange={setFilterStatus}>
                    <SelectTrigger className="bg-white h-9 text-xs">
                      <SelectValue placeholder="Todos" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="todos">Todos os status</SelectItem>
                      <SelectItem value="pago">Pago</SelectItem>
                      <SelectItem value="pendente">Pendente</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            )}

            {tab === "servicos" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 mt-4 border-t border-zinc-100 pt-3">
                {/* Colaborador */}
                <div>
                  <Label className="text-[10px] uppercase font-bold text-zinc-450 tracking-wider">Profissional</Label>
                  <SearchableSelect
                    placeholder="Todos os profissionais"
                    searchPlaceholder="Pesquisar profissional..."
                    options={[
                      { value: "todos", label: "Todos os profissionais" },
                      ...colaboradores.map((c) => ({ value: c.id, label: c.nome }))
                    ]}
                    value={filterColaboradorServico}
                    onValueChange={setFilterColaboradorServico}
                  />
                </div>
                {/* Serviço */}
                <div>
                  <Label className="text-[10px] uppercase font-bold text-zinc-450 tracking-wider">Serviço</Label>
                  <SearchableSelect
                    placeholder="Todos os serviços"
                    searchPlaceholder="Pesquisar serviço..."
                    options={[
                      { value: "todos", label: "Todos os serviços" },
                      ...servicosList.map((s) => ({ value: s.id, label: s.nome }))
                    ]}
                    value={filterServico}
                    onValueChange={setFilterServico}
                  />
                </div>
                {/* Pagamento */}
                <div>
                  <Label className="text-[10px] uppercase font-bold text-zinc-450 tracking-wider">Pagamento</Label>
                  <Select value={filterFormaPagamentoServico} onValueChange={setFilterFormaPagamentoServico}>
                    <SelectTrigger className="bg-white h-9 text-xs">
                      <SelectValue placeholder="Todas" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="todos">Todas as formas</SelectItem>
                      {getFilterPaymentOptions().map((opt) => (
                        <SelectItem key={opt.v} value={opt.v}>{opt.l}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {/* Cliente */}
                <div>
                  <Label className="text-[10px] uppercase font-bold text-zinc-450 tracking-wider">Cliente</Label>
                  <SearchableSelect
                    placeholder="Todos os clientes"
                    searchPlaceholder="Pesquisar cliente..."
                    options={[
                      { value: "todos", label: "Todos os clientes" },
                      ...clientesList.map((c) => ({ value: c.id, label: c.nome }))
                    ]}
                    value={filterClienteServico}
                    onValueChange={setFilterClienteServico}
                  />
                </div>
                {/* Status */}
                <div>
                  <Label className="text-[10px] uppercase font-bold text-zinc-450 tracking-wider">Status</Label>
                  <Select value={filterStatusServico} onValueChange={setFilterStatusServico}>
                    <SelectTrigger className="bg-white h-9 text-xs">
                      <SelectValue placeholder="Todos" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="todos">Todos os status</SelectItem>
                      <SelectItem value="concluido">Concluído</SelectItem>
                      <SelectItem value="agendado">Agendado</SelectItem>
                      <SelectItem value="cancelado">Cancelado</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            )}

            {tab === "agendamentos_cancelados" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 mt-4 border-t border-zinc-100 pt-3">
                {/* Cliente */}
                <div>
                  <Label className="text-[10px] uppercase font-bold text-zinc-450 tracking-wider">Cliente</Label>
                  <SearchableSelect
                    placeholder="Todos os clientes"
                    searchPlaceholder="Pesquisar cliente..."
                    options={[
                      { value: "todos", label: "Todos os clientes" },
                      ...clientesList.map((c) => ({ value: c.id, label: c.nome }))
                    ]}
                    value={filterClienteCancelados}
                    onValueChange={setFilterClienteCancelados}
                  />
                </div>
              </div>
            )}

            {["resultado_consolidado", "rentabilidade_servicos", "rentabilidade_produtos", "analitico_vendas"].includes(tab) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 mt-4 border-t border-zinc-100 pt-3">
                {/* Profissional */}
                <div>
                  <Label className="text-[10px] uppercase font-bold text-zinc-450 tracking-wider">Profissional</Label>
                  <SearchableSelect
                    placeholder="Todos os profissionais"
                    searchPlaceholder="Pesquisar profissional..."
                    options={[
                      { value: "todos", label: "Todos os profissionais" },
                      ...colaboradores.map((c) => ({ value: c.id, label: c.nome }))
                    ]}
                    value={filterOperacionalColab}
                    onValueChange={setFilterOperacionalColab}
                  />
                </div>
                {/* Categoria de Serviço */}
                <div>
                  <Label className="text-[10px] uppercase font-bold text-zinc-450 tracking-wider">Categoria de Serviço</Label>
                  <SearchableSelect
                    placeholder="Todas as categorias"
                    searchPlaceholder="Pesquisar..."
                    options={[
                      { value: "todos", label: "Todas as categorias" },
                      ...categoriesList.map((cat) => ({
                        value: cat.id,
                        label: cat.nome
                      }))
                    ]}
                    value={filterOperacionalCatServico}
                    onValueChange={setFilterOperacionalCatServico}
                  />
                </div>
                {/* Categoria de Produto */}
                <div>
                  <Label className="text-[10px] uppercase font-bold text-zinc-450 tracking-wider">Categoria de Produto</Label>
                  <SearchableSelect
                    placeholder="Todas as categorias"
                    searchPlaceholder="Pesquisar..."
                    options={[
                      { value: "todos", label: "Todas as categorias" },
                      ...[...new Set(produtosList.map(p => p.categoria).filter(Boolean))].map((cat) => ({
                        value: cat,
                        label: cat
                      }))
                    ]}
                    value={filterOperacionalCatProduto}
                    onValueChange={setFilterOperacionalCatProduto}
                  />
                </div>
              </div>
            )}

            {tab && tab.startsWith("estoque") && (
              <div className="mt-4 border-t border-zinc-100 dark:border-zinc-800 pt-4 space-y-3">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <Label className="text-[10px] uppercase font-bold text-zinc-550 tracking-wider">Categorias de Produto</Label>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setFilterEstoqueCategorias(categoriesList.map(c => c.id))}
                        className="text-[10px] text-emerald-600 hover:text-emerald-700 font-semibold"
                      >
                        Marcar Todas
                      </button>
                      <span className="text-zinc-300 text-[10px]">|</span>
                      <button
                        type="button"
                        onClick={() => setFilterEstoqueCategorias([])}
                        className="text-[10px] text-zinc-500 hover:text-zinc-600 font-semibold"
                      >
                        Desmarcar Todas
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 max-h-24 overflow-y-auto p-2.5 border border-zinc-200 dark:border-zinc-800 rounded-lg bg-zinc-50 dark:bg-zinc-950">
                    {categoriesList.length === 0 ? (
                      <span className="text-xs text-zinc-400">Nenhuma categoria cadastrada.</span>
                    ) : (
                      categoriesList.map((cat) => {
                        const checked = filterEstoqueCategorias.includes(cat.id);
                        return (
                          <label
                            key={cat.id}
                            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs cursor-pointer select-none border transition-all ${
                              checked
                                ? "bg-[#84A59D]/10 text-[#3A4F4A] dark:text-[#A8C3BC] dark:bg-[#84A59D]/20 border-[#84A59D] font-medium"
                                : "bg-white text-zinc-500 dark:text-zinc-400 border-zinc-200 hover:bg-zinc-50 dark:bg-zinc-900 dark:border-zinc-800 dark:hover:bg-zinc-800"
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => {
                                if (checked) {
                                  setFilterEstoqueCategorias(filterEstoqueCategorias.filter(id => id !== cat.id));
                                } else {
                                  setFilterEstoqueCategorias([...filterEstoqueCategorias, cat.id]);
                                }
                              }}
                              className="sr-only"
                            />
                            {cat.nome}
                          </label>
                        );
                      })
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-4">
                  {usaProdutoEstoque(tab) && (
                    <div className="w-full md:max-w-xs">
                      <Label className="text-[10px] uppercase font-bold text-zinc-550 tracking-wider">Produto Específico</Label>
                      <SearchableSelect
                        placeholder="Todos os produtos"
                        searchPlaceholder="Pesquisar produto..."
                        options={[
                          { value: "todos", label: "Todos os produtos" },
                          ...produtosList.map((p) => ({ value: p.id, label: p.nome }))
                        ]}
                        value={filterEstoqueProduto}
                        onValueChange={setFilterEstoqueProduto}
                      />
                    </div>
                  )}

                  {tab === "estoque_entradas" && (
                    <div className="w-full md:max-w-[13rem]">
                      <Label htmlFor="numero-nota-entrada" className="text-[10px] uppercase font-bold tracking-wider">Número da NF</Label>
                      <Input id="numero-nota-entrada" type="search" maxLength={100} placeholder="Número exato da nota"
                        value={numeroNotaEntrada} onChange={e => setNumeroNotaEntrada(e.target.value)}
                        onKeyDown={e => {
                          if (e.key === "Enter" && !loadingReport && !loadingFilters) {
                            e.preventDefault();
                            handleGenerate();
                          }
                        }} />
                    </div>
                  )}

                  {usaFornecedor(tab) && (
                    <div className="w-full md:max-w-xs">
                      <Label className="text-[10px] uppercase font-bold text-zinc-550 tracking-wider">Fornecedor</Label>
                      <SearchableSelect
                        placeholder="Todos os fornecedores"
                        searchPlaceholder="Pesquisar fornecedor..."
                        options={[
                          { value: "todos", label: "Todos os fornecedores" },
                          ...fornecedoresList.map((f) => ({ value: f.id, label: f.nome_razosocial || f.nome }))
                        ]}
                        value={filterFornecedorEntradas}
                        onValueChange={setFilterFornecedorEntradas}
                      />
                    </div>
                  )}

                  {tab === "estoque_variacao_preco" && (
                    <div className="flex items-center gap-2 self-end mb-2">
                      <label className="flex items-center gap-2 text-xs font-semibold text-zinc-700 dark:text-zinc-300 cursor-pointer select-none bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/40 px-3 py-2 rounded-lg">
                        <input
                          type="checkbox"
                          checked={filterApenasVariacao}
                          onChange={(e) => setFilterApenasVariacao(e.target.checked)}
                          className="rounded border-zinc-300 text-amber-600 focus:ring-amber-500 w-4 h-4"
                        />
                        <span>Apenas com alteração de preço (Altas/Baixas)</span>
                      </label>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Generate Button Row */}
            <div className="flex flex-wrap items-center justify-between gap-4 mt-4 pt-4 border-t border-zinc-100 dark:border-zinc-800">
              <div className="flex items-center gap-3">
                <Button
                  onClick={handleGenerate}
                  disabled={loadingReport}
                  className="bg-[#84A59D] hover:bg-[#6F9189] text-white font-semibold text-xs px-5 h-9 rounded-lg flex items-center gap-2 shadow-sm"
                >
                  {loadingReport ? (
                    <>
                      <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                      Carregando...
                    </>
                  ) : (
                    <>
                      <Search className="w-4 h-4" />
                      Gerar Consulta
                    </>
                  )}
                </Button>
                {hasChanges && (
                  <span className="text-xs text-amber-600 font-semibold flex items-center gap-1">
                    ⚠️ Filtros modificados. Clique em "Gerar Consulta" para atualizar.
                  </span>
                )}
              </div>
            </div>
            </div>
          </div>
          </div> {/* Fim do Sticky Header Container */}

          {/* Results Area */}
          {!isGenerated ? (tab === "estoque_entradas" ? null : (
            <div className="bg-white border border-zinc-200 rounded-xl p-12 text-center text-zinc-500 shadow-sm max-w-lg mx-auto my-8 no-print">
              <div className="flex justify-center mb-4 text-[#84A59D]">
                <Search className="w-12 h-12 stroke-[1.5] animate-pulse" />
              </div>
              <h3 className="text-base font-semibold text-zinc-800 mb-1">Pronto para gerar o relatório</h3>
              <p className="text-xs text-zinc-500 mb-6">Defina o período e filtros acima e clique em "Gerar Consulta" para carregar as informações.</p>
              <Button
                onClick={handleGenerate}
                className="bg-[#84A59D] hover:bg-[#6F9189] text-white font-semibold text-xs px-6 h-9 rounded-lg"
              >
                Gerar Consulta
              </Button>
            </div>
          )) : reportError ? <PageLoadState error={reportError} onRetry={handleGenerate} /> : loadingReport ? (
            <div className="text-zinc-400 p-12 text-center bg-white border border-zinc-200 rounded-xl shadow-sm no-print">
              <div className="flex justify-center mb-3">
                <span className="w-8 h-8 border-4 border-[#84A59D] border-t-transparent rounded-full animate-spin"></span>
              </div>
              Carregando dados do relatório...
            </div>
          ) : (
            <Tabs value={selectedReport} className="w-full">

        <TabsContent value="dre">
          {!dre ? <div className="text-zinc-400 p-8 text-center">Carregando...</div> : (
            <div className="space-y-6 print-full-width">
              {((dre.alertas || []).length > 0 || (dre.compras_estoque_excluidas || 0) > 0) && <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 text-sm space-y-2">
                {(dre.alertas || []).map((alerta, index) => <p key={index} className="text-amber-700 dark:text-amber-400 text-xs">• {alerta}</p>)}
                {(dre.compras_estoque_excluidas || 0) > 0 && <button type="button" className="text-xs underline" onClick={() => handleDrilldown("Compras de Estoque — fora das despesas do DRE", dre.detalhes?.compras_estoque)}>Conferir compras de estoque excluídas: {fmtBRL(dre.compras_estoque_excluidas)}</button>}
              </div>}
              {/* Print Only Header */}
              <div className="hidden print:block legacy-print-header mb-8 border-b-2 border-zinc-900 pb-4">
                <div className="flex justify-between items-end">
                  <div>
                    <h1 className="text-2xl font-bold tracking-tight text-zinc-900">{empresa?.nome_fantasia || "STUDIO APP"}</h1>
                    <p className="text-xs text-zinc-500">Demonstrativo de Resultado do Exercício (DRE)</p>
                  </div>
                  <div className="text-right text-xs text-zinc-500">
                    <div><strong>Período:</strong> {from ? formatAgendaDate(from) : '-'} a {to ? formatAgendaDate(to) : '-'}</div>
                    <div><strong>Gerado em:</strong> {formatAgendaDateTime(new Date())}</div>
                  </div>
                </div>
              </div>

              {/* Overview Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4 dre-overview">
                {/* Total Receitas */}
                <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl sm:rounded-2xl p-3.5 sm:p-5 shadow-sm hover:shadow-md transition-all">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] sm:text-xs font-bold text-zinc-400 dark:text-zinc-500 uppercase tracking-wider">Total de Receitas</span>
                    <TrendingUp className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-500" />
                  </div>
                  <div className="font-display text-xl sm:text-2xl lg:text-3xl font-bold mt-1.5 text-zinc-800 dark:text-zinc-100">{fmtBRL(dre.receita_bruta)}</div>
                  <p className="text-[10px] text-zinc-500 mt-1">Serviços, vendas e outras receitas</p>
                </div>

                {/* Total Despesas */}
                <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl sm:rounded-2xl p-3.5 sm:p-5 shadow-sm hover:shadow-md transition-all">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] sm:text-xs font-bold text-zinc-400 dark:text-zinc-500 uppercase tracking-wider">Total de Despesas</span>
                    <TrendingDown className="w-4 h-4 sm:w-5 sm:h-5 text-rose-500" />
                  </div>
                  <div className="font-display text-xl sm:text-2xl lg:text-3xl font-bold mt-1.5 text-zinc-800 dark:text-zinc-100">
                    {fmtBRL(dre.total_custos_despesas ?? (dre.despesas_operacionais + (dre.custo_produtos || 0) + (dre.custo_insumos || 0)))}
                  </div>
                  <p className="text-[10px] text-zinc-500 mt-1">Operacionais, CMV e taxas de cartão</p>
                </div>

                {/* Resultado Líquido */}
                <div className={`border rounded-xl sm:rounded-2xl p-3.5 sm:p-5 shadow-sm hover:shadow-md transition-all sm:col-span-2 lg:col-span-1 ${
                  dre.lucro_liquido >= 0 
                    ? "bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-255 dark:border-emerald-800/40" 
                    : "bg-rose-50/50 dark:bg-rose-950/20 border-rose-255 dark:border-rose-800/40"
                }`}>
                  <div className="flex items-center justify-between">
                    <span className={`text-[10px] sm:text-xs font-bold uppercase tracking-wider ${dre.lucro_liquido >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}`}>
                      Resultado Líquido
                    </span>
                    {dre.lucro_liquido >= 0 ? (
                      <TrendingUp className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <TrendingDown className="w-4 h-4 sm:w-5 sm:h-5 text-rose-600 dark:text-rose-400" />
                    )}
                  </div>
                  <div className={`font-display text-xl sm:text-2xl lg:text-3xl font-black mt-1.5 ${dre.lucro_liquido >= 0 ? "text-emerald-700 dark:text-emerald-300" : "text-rose-700 dark:text-rose-300"}`}>
                    {fmtBRL(dre.lucro_liquido)}
                  </div>
                  <p className="text-[10px] text-zinc-500 mt-1">
                    {dre.lucro_liquido >= 0 ? "Lucro líquido do período" : "Prejuízo líquido do período"}
                  </p>
                </div>
              </div>

              <div className="grid lg:grid-cols-3 gap-6 dre-print-layout">
                <div className="lg:col-span-2 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 sm:p-6 space-y-4 shadow-sm print-full-width">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-zinc-100 pb-3 dark:border-zinc-800 gap-3">
                    <h3 className="font-display text-lg font-medium text-zinc-800 dark:text-zinc-100">Demonstração de Resultado</h3>
                    <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                      <Button 
                        onClick={() => window.print()}
                        variant="outline" 
                        size="sm" 
                        className="text-zinc-600 hover:text-zinc-800 border-zinc-200 flex items-center gap-1.5 h-8 px-2.5 text-xs font-semibold rounded-lg dark:border-zinc-800 dark:text-zinc-300 no-print"
                      >
                        <Printer className="w-4 h-4 text-zinc-400" /> Exportar PDF
                      </Button>
                    <Dialog open={dreDetailsOpen} onOpenChange={setDreDetailsOpen}>
                      <DialogTrigger asChild>
                        <Button variant="ghost" size="sm" className="text-[#84A59D] hover:text-[#6F9189] hover:bg-[#EAF0EE] flex items-center gap-1.5 h-8 px-2.5 text-xs font-semibold rounded-lg dark:hover:bg-[#3A4F4A]/30 no-print">
                          <HelpCircle className="w-4 h-4" /> Como é calculado?
                        </Button>
                      </DialogTrigger>
                    <DialogContent className="sm:max-w-2xl max-h-[85vh] overflow-y-auto">
                      <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                          <FileText className="w-5 h-5 text-[#84A59D]" />
                          <span>Entendendo o DRE (Origem e Composição)</span>
                        </DialogTitle>
                      </DialogHeader>
                      <div className="space-y-4 my-2 text-sm text-zinc-600 dark:text-zinc-300">
                        <p className="text-xs text-zinc-500">
                          A Demonstração de Resultado do Exercício (DRE) apresenta o confronto entre as receitas operacionais, custos e despesas operacionais no período selecionado para apurar se a empresa obteve lucro ou prejuízo.
                        </p>

                        <div className="space-y-3 divide-y divide-zinc-100 dark:divide-zinc-800">
                          <div className="pt-2">
                            <span className="font-semibold text-zinc-800 dark:text-zinc-100 block">Receita de Serviços</span>
                            <span className="text-xs text-zinc-500">Serviços concluídos no período, após descontos. Agendamentos futuros e cancelados não compõem o resultado.</span>
                          </div>

                          <div className="pt-3">
                            <span className="font-semibold text-zinc-800 dark:text-zinc-100 block">Receita de Vendas Diretas</span>
                            <span className="text-xs text-zinc-500">Faturamento total obtido através da comercialização direta de produtos físicos no balcão da loja.</span>
                          </div>

                          <div className="pt-3">
                            <span className="font-semibold text-zinc-800 dark:text-zinc-100 block">Outras Receitas</span>
                            <span className="text-xs text-zinc-500">Valores adicionais recebidos pela empresa que não fazem parte do core business (ex: comissões extras, parcerias, taxas de terceiros).</span>
                          </div>

                          <div className="pt-3">
                            <span className="font-semibold text-zinc-800 dark:text-zinc-100 block">Receita Registrada</span>
                            <span className="text-xs font-mono text-[#84A59D] block">Fórmula: Receita de Serviços + Receita de Vendas Diretas + Outras Receitas (após descontos)</span>
                            <span className="text-xs text-zinc-500">Receita registrada após os descontos das operações, antes da dedução dos custos e despesas cadastrados.</span>
                          </div>

                          <div className="pt-3">
                            <span className="font-semibold text-rose-500 block">(-) Custo dos Produtos Vendidos (CMV)</span>
                            <span className="text-xs text-zinc-500">Custo direto de aquisição/fornecedor das mercadorias que foram vendidas no período analisado.</span>
                          </div>

                          <div className="pt-3">
                            <span className="font-semibold text-zinc-800 dark:text-zinc-100 block">Lucro Bruto</span>
                            <span className="text-xs font-mono text-emerald-600 block">Fórmula: Receita Registrada - CMV - Insumos Consumidos</span>
                            <span className="text-xs text-zinc-500">O resultado operacional bruto da empresa após deduzir o custo direto de fabricação ou aquisição de produtos.</span>
                          </div>

                          <div className="pt-3">
                            <span className="font-semibold text-zinc-800 dark:text-zinc-100 block">Despesas Operacionais</span>
                            <span className="text-xs text-zinc-500">Despesas cadastradas, inclusive sem classificação, somadas às comissões de serviços e produtos e às taxas de cartão.</span>
                          </div>

                          <div className="pt-3 pl-3 border-l-2 border-zinc-200 dark:border-zinc-700 space-y-2">
                            <div>
                              <span className="font-medium text-zinc-700 dark:text-zinc-200 block">(-) Despesas Fixas</span>
                              <span className="text-xs text-zinc-500">Gastos fixos recorrentes que não flutuam com as vendas (ex: aluguel, internet, salários de colaboradores fixos).</span>
                            </div>
                            <div>
                              <span className="font-medium text-zinc-700 dark:text-zinc-200 block">(-) Despesas Variáveis</span>
                              <span className="text-xs text-zinc-500">Despesas variáveis cadastradas, como impostos diretos. Insumos consumidos e comissões são apresentados separadamente.</span>
                            </div>
                            <div>
                              <span className="font-medium text-zinc-700 dark:text-zinc-200 block">(-) Taxas de Cartão de Crédito / Débito</span>
                              <span className="text-xs text-zinc-500">Tarifas cobradas pelas adquirentes e operadoras de cartão de crédito e débito sobre cada transação financeira realizada.</span>
                            </div>
                          </div>

                          <div className="pt-3">
                            <span className="font-semibold text-zinc-800 dark:text-zinc-100 block">Total Despesas Operacionais</span>
                            <span className="text-xs font-mono text-rose-500 block">Fórmula: Despesas Fixas + Variáveis + Não Classificadas + Comissões + Taxas de Cartão</span>
                            <span className="text-xs text-zinc-500">Gasto operacional consolidado total do estabelecimento no período selecionado.</span>
                          </div>

                          <div className="pt-3">
                            <span className="font-semibold text-zinc-800 dark:text-zinc-100 block">Lucro Líquido</span>
                            <span className="text-xs font-mono text-emerald-600 block">Fórmula: Lucro Bruto - Total Despesas Operacionais</span>
                            <span className="text-xs text-zinc-500">Resultado final líquido do estabelecimento. Se positivo, representa o lucro líquido real; se negativo, prejuízo.</span>
                          </div>
                        </div>
                      </div>
                    </DialogContent>
                  </Dialog>
                </div>
              </div>
                <div className="space-y-3 text-sm divide-y divide-zinc-100 dark:divide-zinc-800">
                  <div className="pt-2">
                    <DRE_Row 
                      label="Receita de Serviços" 
                      value={dre.receita_servicos} 
                      onClick={() => handleDrilldown("Receita de Serviços", dre.detalhes?.agendamentos)}
                    />
                  </div>
                  <div className="pt-2">
                    <DRE_Row 
                      label="Receita de Vendas Diretas" 
                      value={dre.receita_vendas_diretas} 
                      onClick={() => handleDrilldown("Receita de Vendas Diretas", dre.detalhes?.vendas)}
                    />
                  </div>
                  <div className="pt-2">
                    <DRE_Row 
                      label="Outras Receitas" 
                      value={dre.outras_receitas} 
                      onClick={() => handleDrilldown("Outras Receitas", dre.detalhes?.outras_receitas)}
                    />
                  </div>

                  {/* Outras Receitas por Categoria */}
                  {dre.receitas_por_categoria && Object.keys(dre.receitas_por_categoria).length > 0 && (
                    <div className="pt-3 pl-3 border-l border-zinc-200 dark:border-zinc-700 mt-2 space-y-1 bg-zinc-50/50 dark:bg-zinc-900/30 p-2.5 rounded-lg">
                      <div className="text-[10px] uppercase font-bold text-zinc-400 tracking-wider mb-1.5 flex items-center gap-1">
                        <TrendingUp className="w-3 h-3 text-[#84A59D]" /> Receitas por Categoria
                      </div>
                      {Object.entries(dre.receitas_por_categoria).map(([cat, val]) => (
                        <div 
                          key={cat} 
                          onClick={() => handleDrilldown(`Receitas: ${cat}`, dre.detalhes?.outras_receitas.filter(r => r.categoria === cat))}
                          className="flex items-center justify-between text-xs py-1 hover:bg-zinc-100 dark:hover:bg-zinc-800 px-1.5 rounded cursor-pointer group"
                        >
                          <span className="text-zinc-500 dark:text-zinc-400 font-medium group-hover:text-[#3A4F4A] dark:group-hover:text-[#EAF0EE]">{cat}</span>
                          <span className="font-mono text-zinc-800 dark:text-zinc-150 font-semibold">{fmtBRL(val)}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="border-t border-zinc-200 dark:border-zinc-800 pt-3">
                    <DRE_Row label="Receita Registrada (após descontos)" value={dre.receita_bruta} bold />
                  </div>
                  <div className="pt-2">
                    <DRE_Row 
                      label="(-) Custo dos Produtos Vendidos" 
                      value={-dre.custo_produtos} 
                      negative 
                      onClick={() => handleDrilldown("Custo dos Produtos Vendidos (CMV)", dre.detalhes?.cmv)}
                    />
                  </div>
                  <DRE_Row label="(-) Insumos Consumidos nos Serviços" value={-(dre.custo_insumos || 0)} negative
                    onClick={() => handleDrilldown("Insumos Consumidos", dre.detalhes?.insumos)} />
                  <div className="border-t border-zinc-200 dark:border-zinc-800 pt-3">
                    <DRE_Row label="Lucro Bruto" value={dre.lucro_bruto} bold highlight />
                  </div>
                  
                  {/* Despesas */}
                  <div className="border-t border-zinc-200 dark:border-zinc-800 pt-4 mt-4">
                    <div className="font-semibold text-zinc-800 dark:text-zinc-150 mb-2">Despesas Operacionais</div>
                    <div className="space-y-2 pl-2">
                      <DRE_Row 
                        label="(-) Despesas Fixas" 
                        value={-dre.despesas.fixas} 
                        negative 
                        onClick={() => handleDrilldown("Despesas Fixas", dre.detalhes?.despesas.filter(d => d.tipo === 'fixo'))}
                      />
                      <DRE_Row 
                        label="(-) Despesas Variáveis" 
                        value={-dre.despesas.variaveis} 
                        negative 
                        onClick={() => handleDrilldown("Despesas Variáveis", dre.detalhes?.despesas.filter(d => d.tipo === 'variavel'))}
                      />
                      <DRE_Row label="(-) Despesas Não Classificadas" value={-(dre.despesas.nao_classificadas || 0)} negative
                        onClick={() => handleDrilldown("Despesas Não Classificadas", dre.detalhes?.despesas?.filter(d => d.tipo === 'nao_classificado'))} />
                      <DRE_Row label="(-) Comissões de Colaboradores" value={-(dre.comissoes || 0)} negative
                        onClick={() => handleDrilldown("Comissões de Colaboradores", dre.detalhes?.comissoes)} />
                      <DRE_Row label="(-) Outras Taxas de Cartão" value={-(dre.taxas_cartao.outros || 0)} negative
                        onClick={() => handleDrilldown("Outras Taxas de Cartão", dre.detalhes?.taxas_cartao?.filter(d => d.tipo === 'outros'))} />
                      <DRE_Row 
                        label="(-) Taxas de Cartão Crédito" 
                        value={-dre.taxas_cartao.credito} 
                        negative
                        onClick={() => handleDrilldown("Taxas de Cartão Crédito", dre.detalhes?.taxas_cartao?.filter(d => d.tipo === "credito"))}
                      />
                      <DRE_Row 
                        label="(-) Taxas de Cartão Débito" 
                        value={-dre.taxas_cartao.debito} 
                        negative
                        onClick={() => handleDrilldown("Taxas de Cartão Débito", dre.detalhes?.taxas_cartao?.filter(d => d.tipo === "debito"))}
                      />
                    </div>

                    {/* Despesas por Categoria */}
                    {dre.despesas_por_categoria && Object.keys(dre.despesas_por_categoria).length > 0 && (
                      <div className="pt-3 pl-3 border-l border-zinc-200 dark:border-zinc-700 mt-3 space-y-1 bg-zinc-50/50 dark:bg-zinc-900/30 p-2.5 rounded-lg">
                        <div className="text-[10px] uppercase font-bold text-zinc-400 tracking-wider mb-1.5 flex items-center gap-1">
                          <Tag className="w-3 h-3 text-[#84A59D]" /> Despesas por Categoria
                        </div>
                        {Object.entries(dre.despesas_por_categoria).map(([cat, val]) => (
                          <div 
                            key={cat} 
                            onClick={() => handleDrilldown(`Despesas: ${cat}`, dre.detalhes?.despesas_operacionais?.filter(d => d.categoria === cat))}
                            className="flex items-center justify-between text-xs py-1 hover:bg-zinc-100 dark:hover:bg-zinc-800 px-1.5 rounded cursor-pointer group"
                          >
                            <span className="text-zinc-500 dark:text-zinc-400 font-medium group-hover:text-[#3A4F4A] dark:group-hover:text-[#EAF0EE]">{cat}</span>
                            <span className="font-mono text-zinc-800 dark:text-zinc-150 font-semibold">{fmtBRL(val)}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="border-t border-zinc-100 dark:border-zinc-800 pt-3 mt-2">
                      <DRE_Row label="Total Despesas Operacionais" value={-dre.despesas_operacionais} bold negative onClick={() => handleDrilldown("Despesas Operacionais", dre.detalhes?.despesas_operacionais)} />
                    </div>
                  </div>
                  
                  <DRE_Row label="Total de Custos e Despesas" value={-(dre.total_custos_despesas || 0)} bold negative
                    onClick={() => handleDrilldown("Todos os Custos e Despesas", dre.detalhes?.custos_despesas)} />
                  <p className="text-sm text-zinc-500">Margem líquida: {Number(dre.margem_liquida || 0).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%</p>
                  {/* Resultado Líquido em Destaque */}
                  <div className={`border-t-2 border-zinc-300 dark:border-zinc-700 pt-4 mt-4 p-3 rounded-lg flex items-center justify-between ${
                    dre.lucro_liquido >= 0 
                      ? "bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-800/30" 
                      : "bg-rose-50/60 dark:bg-rose-950/20 border border-rose-100 dark:border-rose-800/30"
                  }`}>
                    <div>
                      <span className="text-xs uppercase font-bold text-zinc-500 tracking-wider">Resultado Líquido do Exercício</span>
                      <h4 className={`text-base font-bold font-display mt-0.5 ${dre.lucro_liquido >= 0 ? "text-emerald-700 dark:text-emerald-400" : "text-rose-700 dark:text-rose-400"}`}>
                        {dre.lucro_liquido >= 0 ? "Lucro Líquido Apurado" : "Prejuízo Líquido Registrado"}
                      </h4>
                    </div>
                    <div className={`text-2xl font-black font-mono font-display ${dre.lucro_liquido >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}`}>
                      {fmtBRL(dre.lucro_liquido)}
                    </div>
                  </div>
                </div>

                {/* Drilldown Dialog Component */}
                <Dialog open={drilldownOpen} onOpenChange={setDrilldownOpen}>
                  <DialogContent className="sm:max-w-5xl md:max-w-6xl lg:max-w-7xl max-h-[90vh] overflow-y-auto w-[96vw] rounded-xl p-6 md:p-8 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-100">
                    <DialogHeader>
                      <DialogTitle className="flex items-center gap-2 text-xl md:text-2xl font-semibold text-[#3A4F4A] dark:text-[#EAF0EE]">
                        <FileText className="w-6 h-6 text-[#84A59D]" />
                        <span>Detalhamento DRE: {drilldownTitle}</span>
                      </DialogTitle>
                      <p className="text-xs sm:text-sm text-zinc-500 mt-1">
                        {isCardDrilldown ? "Uma linha por pagamento em cartão. O total das taxas abaixo corresponde ao valor apresentado no DRE. Em filtros por categoria, a base e a taxa são proporcionais aos itens selecionados." : "Detalhamento analítico de lançamentos que compõem o valor no período selecionado."}
                      </p>
                    </DialogHeader>

                    {/* Drilldown List/Table */}
                    <div className="my-5">
                      {drilldownData.length === 0 ? (
                        <div className="py-12 text-center text-zinc-400 text-sm border border-zinc-200 dark:border-zinc-800 rounded-xl bg-white dark:bg-zinc-900 shadow-sm">
                          Nenhum lançamento encontrado para este item no período.
                        </div>
                      ) : (
                        <>
                          {/* Desktop Table View */}
                          <div className="hidden md:block overflow-x-auto border border-zinc-200 dark:border-zinc-800 rounded-xl max-h-[60vh] overflow-y-auto shadow-sm">
                            <table className="w-full text-xs sm:text-sm text-left border-collapse">
                              <thead className="bg-zinc-50 dark:bg-zinc-950 border-b border-zinc-200 dark:border-zinc-800 text-[10px] sm:text-xs uppercase font-bold text-zinc-500 tracking-wider">
                                <tr>
                                  <th className="px-5 py-4">Data</th>
                                  <th className="px-5 py-4">Lançamento / Descrição</th>
                                  <th className="px-5 py-4">Categoria</th>
                                  <th className="px-5 py-4 text-center">
                                    <div className="inline-flex items-center justify-center gap-1">
                                      <span>Status</span>
                                      <Popover>
                                        <PopoverTrigger asChild>
                                          <button type="button" title="Clique para ver o significado dos status" className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-100 transition-colors p-0.5 rounded cursor-pointer">
                                            <HelpCircle className="w-3.5 h-3.5" />
                                          </button>
                                        </PopoverTrigger>
                                        <PopoverContent side="bottom" align="center" className="w-[360px] sm:w-[460px] p-4 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl rounded-xl text-left z-50">
                                          <div className="text-xs font-bold text-zinc-900 dark:text-zinc-100 mb-2.5 border-b border-zinc-150 dark:border-zinc-800 pb-2">
                                            Significado dos Status no DRE
                                          </div>
                                          <div className="overflow-x-auto">
                                            <table className="mobile-record-table w-full text-[11px] text-left border-collapse">
                                              <thead>
                                                <tr className="border-b border-zinc-150 dark:border-zinc-800 text-zinc-400 font-semibold uppercase text-[9px] tracking-wider">
                                                  <th className="pb-2 pr-3">Status</th>
                                                  <th className="pb-2 pr-3">Onde aparece</th>
                                                  <th className="pb-2">O que significa</th>
                                                </tr>
                                              </thead>
                                              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/60 leading-relaxed text-zinc-650 dark:text-zinc-300">
                                                <tr>
                                                  <td data-label="Status" className="py-2 pr-3 font-semibold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">Concluído / Pago</td>
                                                  <td data-label="Onde aparece" className="py-2 pr-3 text-zinc-500 whitespace-nowrap">Atendimentos e Vendas</td>
                                                  <td data-label="O que significa" className="py-2">O cliente realizou o serviço e efetuou o pagamento.</td>
                                                </tr>
                                                <tr>
                                                  <td data-label="Status" className="py-2 pr-3 font-semibold text-amber-600 dark:text-amber-400 whitespace-nowrap">Provisionado</td>
                                                  <td data-label="Onde aparece" className="py-2 pr-3 text-zinc-500 whitespace-nowrap">Comissões</td>
                                                  <td data-label="O que significa" className="py-2">O colaborador tem direito ao valor, mas a comissão ainda não foi fechada/paga.</td>
                                                </tr>
                                                <tr>
                                                  <td data-label="Status" className="py-2 pr-3 font-semibold text-teal-600 dark:text-teal-400 whitespace-nowrap">Retido</td>
                                                  <td data-label="Onde aparece" className="py-2 pr-3 text-zinc-500 whitespace-nowrap">Taxas de Cartão</td>
                                                  <td data-label="O que significa" className="py-2">O custo da taxa já foi apropriado na transação (descontado pela maquininha).</td>
                                                </tr>
                                                <tr>
                                                  <td data-label="Status" className="py-2 pr-3 font-semibold text-zinc-700 dark:text-zinc-300 whitespace-nowrap">Pendente / Pago</td>
                                                  <td data-label="Onde aparece" className="py-2 pr-3 text-zinc-500 whitespace-nowrap">Despesas</td>
                                                  <td data-label="O que significa" className="py-2">Contas a pagar com boleto/PIX registradas no financeiro.</td>
                                                </tr>
                                              </tbody>
                                            </table>
                                          </div>
                                        </PopoverContent>
                                      </Popover>
                                    </div>
                                  </th>
                                  {isCardDrilldown && <th className="px-5 py-4 text-right">Base no cartão</th>}
                                  {isCardDrilldown && <th className="px-5 py-4 text-right">Taxa %</th>}
                                  <th className="px-5 py-4 text-right">{isCardDrilldown ? "Valor da taxa" : "Valor"}</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800 font-medium">
                                {drilldownData.map((item, idx) => (
                                  <tr key={idx} className="hover:bg-zinc-50/50 dark:hover:bg-zinc-900/30">
                                    <td className="px-5 py-4 whitespace-nowrap text-zinc-500 font-mono">
                                      {item.data ? formatAgendaDate(item.data) : '-'}
                                    </td>
                                    <td className="px-5 py-4 font-semibold text-zinc-800 dark:text-zinc-100">
                                      {item.descricao}
                                      <DreDetailMetadata item={item} showCalculation={!isCardDrilldown} />
                                    </td>
                                    <td className="px-5 py-4">
                                      <span className="bg-zinc-100 dark:bg-zinc-800 px-2 py-0.5 rounded text-[10px] text-zinc-600 dark:text-zinc-300">
                                        {item.categoria}
                                      </span>
                                    </td>
                                    <td className="px-5 py-4 text-center">
                                      <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider ${
                                        item.status === 'Pago' || item.status === 'pago' || item.status === 'Recebido' || item.status === 'concluido'
                                          ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/40'
                                          : item.status === 'Cancelado' || item.status === 'cancelado'
                                          ? 'bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800/40'
                                          : 'bg-amber-50 dark:bg-amber-950/30 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-800/40'
                                      }`}>
                                        {item.status === 'concluido' ? 'Concluído' : item.status}
                                      </span>
                                    </td>
                                    {isCardDrilldown && <td className="px-5 py-4 text-right font-mono whitespace-nowrap">{fmtBRL(item.base_calculo)}</td>}
                                    {isCardDrilldown && <td className="px-5 py-4 text-right font-mono whitespace-nowrap">{item.percentual != null ? `${Number(item.percentual).toLocaleString('pt-BR')}%` : 'Não registrada'}</td>}
                                    <td className="px-5 py-4 text-right font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                                      {fmtBRL(item.valor)}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>

                          {/* Mobile Cards View */}
                          <div className="block md:hidden space-y-3 max-h-[60vh] overflow-y-auto pr-1">
                            {drilldownData.map((item, idx) => (
                              <div key={idx} className="bg-zinc-50 dark:bg-zinc-900/50 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 space-y-2.5 shadow-sm">
                                <div className="flex items-center justify-between">
                                  <span className="text-[10px] font-mono font-bold text-zinc-400 dark:text-zinc-500">
                                    {item.data ? formatAgendaDate(item.data) : '-'}
                                  </span>
                                  <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider ${
                                    item.status === 'Pago' || item.status === 'pago' || item.status === 'Recebido' || item.status === 'concluido'
                                      ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/40'
                                      : item.status === 'Cancelado' || item.status === 'cancelado'
                                      ? 'bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800/40'
                                      : 'bg-amber-50 dark:bg-amber-950/30 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-800/40'
                                  }`}>
                                    {item.status === 'concluido' ? 'Concluído' : item.status}
                                  </span>
                                </div>
                                
                                <div className="font-semibold text-xs text-zinc-800 dark:text-zinc-100">
                                  {item.descricao}
                                  <DreDetailMetadata item={item} showCalculation={!isCardDrilldown} />
                                </div>
                                
                                <div className="flex items-center justify-between pt-2 border-t border-zinc-150 dark:border-zinc-800 text-xs">
                                  <span className="bg-zinc-100 dark:bg-zinc-800 px-2 py-0.5 rounded text-[10px] text-zinc-650 dark:text-zinc-350 font-medium">
                                    {item.categoria}
                                  </span>
                                  <span className="font-mono font-bold text-zinc-900 dark:text-zinc-100">
                                    {fmtBRL(item.valor)}
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </>
                      )}
                    </div>

                    <DialogFooter className="mt-4">
                      <div className="flex w-full items-center justify-between">
                        <div className="text-xs font-bold text-zinc-500">
                          {isCardDrilldown ? "Total de Taxas:" : "Total Acumulado:"}{" "}
                          <span className="font-mono text-sm text-[#3A4F4A] dark:text-[#EAF0EE]">
                            {fmtBRL(Number(drilldownData.reduce((acc, x) => acc + (Number(x.valor) || 0), 0).toFixed(2)))}
                          </span>
                        </div>
                        <Button onClick={() => setDrilldownOpen(false)} className="bg-[#84A59D] hover:bg-[#6F9189] text-white text-xs px-4 h-9 rounded-lg">
                          Fechar Detalhes
                        </Button>
                      </div>
                    </DialogFooter>
                  </DialogContent>
                 </Dialog>
              </div>
              <div className="space-y-4">
                <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 shadow-sm">
                  <div className="text-xs uppercase tracking-wider text-zinc-400">Atendimentos</div>
                  <div className="font-display text-4xl font-semibold mt-1 text-[#3A4F4A] dark:text-[#EAF0EE]">{dre.total_atendimentos}</div>
                </div>
                <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 shadow-sm">
                  <div className="text-xs uppercase tracking-wider text-zinc-400">Vendas diretas</div>
                  <div className="font-display text-4xl font-semibold mt-1 text-[#3A4F4A] dark:text-[#EAF0EE]">{dre.total_vendas_diretas}</div>
                </div>
                <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 shadow-sm">
                  <div className="text-xs uppercase tracking-wider text-zinc-400">Taxas de cartão</div>
                  <div className="font-display text-2xl font-semibold mt-1 text-rose-600 dark:text-rose-400">{fmtBRL(dre.taxas_cartao.total)}</div>
                  <div className="text-xs text-zinc-500 mt-2 space-y-0.5">
                    <div>Crédito: {fmtBRL(dre.taxas_cartao.credito)} {dre.taxas_cartao.credito_dias !== undefined && `(Prazo: ${dre.taxas_cartao.credito_dias}d)`}</div>
                    <div>Débito: {fmtBRL(dre.taxas_cartao.debito)} {dre.taxas_cartao.debito_dias !== undefined && `(Prazo: ${dre.taxas_cartao.debito_dias}d)`}</div>
                  </div>
                  {dre.taxas_cartao.pmr !== undefined && (
                    <div className="mt-3 pt-3 border-t border-zinc-100 dark:border-zinc-800 text-xs text-zinc-650 dark:text-zinc-400 flex items-center justify-between font-semibold">
                      <span>Prazo Médio de Recebimento (PMR)</span>
                      <span className="text-zinc-800 dark:text-zinc-100 font-bold bg-zinc-50 dark:bg-zinc-950 px-2 py-0.5 border border-zinc-150 dark:border-zinc-800 rounded">{dre.taxas_cartao.pmr} dias</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
            </div>
          )}
        </TabsContent>

        <TabsContent value="comparativo_desempenho">
          {renderComparativoReport()}
        </TabsContent>

        <TabsContent value={mensal ? "faturamento_mensal" : "faturamento_diario"}>
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-sm overflow-hidden print-full-width">
            <div className="flex items-center justify-between gap-3 p-4 sm:p-5 border-b border-zinc-100 dark:border-zinc-800">
              <div>
                <h2 className="font-semibold text-zinc-800 dark:text-zinc-100">{mensal ? "Resumo por mês" : "Resumo por dia"}</h2>
                <p className="text-xs text-zinc-500 mt-1">{mensal ? "A frequência soma os clientes distintos de cada dia. A média divide o total pela frequência. Apenas as datas selecionadas entram no cálculo." : "Frequência conta clientes distintos com atendimento concluído no dia."}</p>
              </div>
              <Button onClick={() => window.print()} variant="outline" size="sm" className="h-8 text-xs no-print"><Printer className="w-4 h-4 mr-1.5" /> Exportar PDF</Button>
            </div>
            <div className="overflow-x-auto">
              <table className="mobile-record-table w-full text-sm">
                <thead className="bg-[#DCE8EB] dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200">
                  <tr>
                    <th className="px-4 py-3 text-left font-semibold">{mensal ? "Mês" : "Data"}</th>
                    <th className="px-4 py-3 text-left font-semibold">{mensal ? "Ano" : "Dia"}</th>
                    <th className="px-4 py-3 text-right font-semibold">Frequência</th>
                    <th className="px-4 py-3 text-right font-semibold">Serviços</th>
                    <th className="px-4 py-3 text-right font-semibold">Produtos</th>
                    <th className="px-4 py-3 text-right font-semibold">Total</th>
                    <th className="px-4 py-3 text-right font-semibold">Média</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {linhasFaturamento.map((dia) => {
                    const date = new Date(`${dia.data}T12:00:00Z`);
                    const periodo = date.toLocaleDateString("pt-BR", mensal ? { month: "long", timeZone: AGENDA_TIME_ZONE } : { weekday: "long", timeZone: AGENDA_TIME_ZONE });
                    return <tr key={dia.data} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/50">
                      <td data-label={mensal ? "Mês" : "Data"} className="px-4 py-2.5 whitespace-nowrap capitalize">{mensal ? periodo : formatAgendaDate(dia.data)}</td>
                      <td data-label={mensal ? "Ano" : "Dia"} className="px-4 py-2.5 capitalize">{mensal ? dia.data.slice(0, 4) : periodo}</td>
                      <td data-label="Frequência" className="px-4 py-2.5 text-right tabular-nums">{dia.frequencia}</td>
                      <td data-label="Serviços" className="px-4 py-2.5 text-right font-mono whitespace-nowrap">{fmtBRL(dia.valor_servicos)}</td>
                      <td data-label="Produtos" className="px-4 py-2.5 text-right font-mono whitespace-nowrap">{fmtBRL(dia.valor_produtos)}</td>
                      <td data-label="Total" className="px-4 py-2.5 text-right font-mono font-semibold whitespace-nowrap">{fmtBRL(dia.total)}</td>
                      <td data-label="Média" className="px-4 py-2.5 text-right font-mono whitespace-nowrap">{fmtBRL(dia.media)}</td>
                    </tr>;
                  })}
                </tbody>
                <tfoot className="bg-[#DCE8EB] dark:bg-zinc-800 font-semibold">
                  <tr>
                    <td className="px-4 py-3" colSpan={2}>Total do período</td>
                    <td data-label="Frequência" className="px-4 py-3 text-right tabular-nums">{faturamentoDiario?.totais?.frequencia || 0}</td>
                    <td data-label="Serviços" className="px-4 py-3 text-right font-mono whitespace-nowrap">{fmtBRL(faturamentoDiario?.totais?.valor_servicos)}</td>
                    <td data-label="Produtos" className="px-4 py-3 text-right font-mono whitespace-nowrap">{fmtBRL(faturamentoDiario?.totais?.valor_produtos)}</td>
                    <td data-label="Total" className="px-4 py-3 text-right font-mono whitespace-nowrap">{fmtBRL(faturamentoDiario?.totais?.total)}</td>
                    <td data-label="Média" className="px-4 py-3 text-right font-mono whitespace-nowrap">{fmtBRL(faturamentoDiario?.totais?.media)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="caixa">
          {!caixa ? <div className="text-zinc-400 p-8 text-center">Carregando...</div> : (
            <div className="space-y-4 sm:space-y-6">
              <div className="flex items-center justify-between gap-3 no-print">
                <h2 className="text-base sm:text-lg font-semibold text-zinc-800 dark:text-zinc-100">Resumo de Caixa</h2>
                <Button onClick={() => window.print()} variant="outline" size="sm" className="h-9 shrink-0">
                  <Printer className="w-4 h-4 mr-1.5" /> Imprimir / Salvar PDF
                </Button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
                <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3.5 sm:p-5 shadow-sm flex items-center justify-between">
                  <div>
                    <div className="text-[10px] sm:text-xs uppercase tracking-wider text-zinc-400 font-bold">Total recebido</div>
                    <div className="font-display text-xl sm:text-2xl lg:text-3xl font-black mt-1 text-zinc-800 dark:text-zinc-100">{fmtBRL(caixa.totais.bruto || (caixa.totais.geral + (caixa.totais.troco || 0)))}</div>
                    <div className="text-[10px] sm:text-xs text-zinc-500 mt-1">Valor informado nos {caixa.total_pagamentos} pagamentos, antes do troco</div>
                  </div>
                  <div className="bg-zinc-50 dark:bg-zinc-800 p-2.5 sm:p-3 rounded-full">
                    <TrendingUp className="w-5 h-5 sm:w-6 sm:h-6 text-zinc-500 dark:text-zinc-400" />
                  </div>
                </div>
                
                <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3.5 sm:p-5 shadow-sm flex items-center justify-between">
                  <div>
                    <div className="text-[10px] sm:text-xs uppercase tracking-wider text-rose-500 font-bold">Total de Troco Concedido</div>
                    <div className="font-display text-xl sm:text-2xl lg:text-3xl font-black mt-1 text-rose-600 dark:text-rose-400">{fmtBRL(caixa.totais.troco || 0)}</div>
                    <div className="text-[10px] sm:text-xs text-zinc-500 mt-1">Devolvido ao cliente</div>
                  </div>
                  <div className="bg-rose-50 dark:bg-rose-950/20 p-2.5 sm:p-3 rounded-full">
                    <TrendingDown className="w-5 h-5 sm:w-6 sm:h-6 text-rose-500" />
                  </div>
                </div>

                <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3.5 sm:p-5 shadow-sm flex items-center justify-between border-l-4 border-l-[#84A59D]">
                  <div>
                    <div className="text-[10px] sm:text-xs uppercase tracking-wider text-[#84A59D] font-bold">Valor considerado no caixa</div>
                    <div className="font-display text-xl sm:text-2xl lg:text-3xl font-black mt-1 text-[#3A4F4A] dark:text-[#EAF0EE]">{fmtBRL(caixa.totais.geral)}</div>
                    <div className="text-[10px] sm:text-xs text-zinc-500 mt-1">Após troco e crédito gerado; sem descontar taxas de cartão</div>
                  </div>
                  <div className="bg-[#84A59D]/10 p-2.5 sm:p-3 rounded-full">
                    <Coins className="w-5 h-5 sm:w-6 sm:h-6 text-[#84A59D]" />
                  </div>
                </div>
              </div>
              
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-4">
                {["dinheiro", "pix", "cartao_credito", "cartao_debito", "vale", "credito_cliente"].map((k) => (
                  <div 
                    key={k} 
                    onClick={() => { setDetailsSearchQuery(""); setDetailsForma(k); }}
                    className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 sm:p-5 shadow-sm hover:shadow-md hover:border-[#84A59D] transition-all cursor-pointer group active:scale-[0.98]"
                  >
                    <div className="text-[10px] sm:text-xs uppercase tracking-wider text-zinc-400 font-bold group-hover:text-[#84A59D] transition-colors truncate">{FORMA_LABELS[k]}</div>
                    <div className="font-display text-lg sm:text-2xl font-bold mt-1 text-zinc-700 dark:text-zinc-200 group-hover:text-zinc-900 transition-colors">{fmtBRL(caixa.totais[k])}</div>
                    <div className="text-[9px] sm:text-[10px] text-zinc-400 font-normal mt-1.5 flex items-center gap-1 group-hover:text-[#84A59D] transition-colors">
                      Detalhes →
                    </div>
                  </div>
                ))}
              </div>

              {/* Modal de Detalhes do Caixa */}
              <Dialog open={!!detailsForma} onOpenChange={(open) => { if (!open) setDetailsForma(null); }}>
                <DialogContent className="w-[calc(100vw-1rem)] sm:w-[92vw] xl:w-[94vw] max-w-[1500px] h-[92dvh] max-h-[92dvh] flex flex-col gap-0 overflow-hidden p-0 sm:p-5 bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800">
                  <DialogHeader className="shrink-0 p-4 pb-3 sm:p-0 sm:pb-4 border-b border-zinc-150 dark:border-zinc-800">
                    <DialogTitle className="flex items-center gap-2 text-xl sm:text-2xl font-semibold text-[#3A4F4A] dark:text-[#EAF0EE]">
                      <Banknote className="w-5 h-5 text-[#84A59D]" />
                      <span>Detalhamento de Caixa - {FORMA_LABELS[detailsForma]}</span>
                    </DialogTitle>
                    <div className="text-sm text-zinc-500 dark:text-zinc-400 mt-2 font-medium flex flex-wrap gap-x-4 gap-y-1.5">
                      <span>Data do agendamento/venda: <b className="text-zinc-750 dark:text-zinc-300">{formatAgendaDate(from)}</b> a <b className="text-zinc-750 dark:text-zinc-300">{formatAgendaDate(to)}</b></span>
                      <span>Recebido por: <b className="text-zinc-750 dark:text-zinc-300">{filterCaixaRecebedor === 'todos' ? 'Todos' : caixa.usuarios_recebimento?.find(u => u.id === filterCaixaRecebedor)?.nome || 'Não identificado (histórico)'}</b></span>
                      <span>Profissional: <b className="text-zinc-750 dark:text-zinc-300">{colaboradorId === 'todos' ? 'Todos' : colaboradores.find(c => c.id === colaboradorId)?.nome}</b></span>
                      {filterCaixaForma !== 'todos' && <span>Forma: <b className="text-zinc-750 dark:text-zinc-300">{getFormaLabel(filterCaixaForma)}</b></span>}
                      {filterCaixaOrigem !== 'todos' && <span>Origem: <b className="text-zinc-750 dark:text-zinc-300">{{ servico: 'Serviços', venda: 'Vendas de produtos', outro: 'Sem vínculo' }[filterCaixaOrigem]}</b></span>}
                      {filterCaixaCliente !== 'todos' && <span>Cliente: <b className="text-zinc-750 dark:text-zinc-300">{clientesList.find(c => c.id === filterCaixaCliente)?.nome}</b></span>}
                      {filterCaixaStatus !== 'todos' && <span>Status: <b className="text-zinc-750 dark:text-zinc-300">{filterCaixaStatus}</b></span>}
                    </div>
                  </DialogHeader>

                  {/* Search bar and Summary */}
                  <div className="shrink-0 flex flex-col lg:flex-row lg:items-center justify-between gap-3 p-4 sm:px-0 sm:py-3 border-b border-zinc-150 dark:border-zinc-800">
                    <div className="flex items-center gap-2 w-full sm:max-w-xs md:max-w-sm bg-zinc-50 dark:bg-zinc-850 rounded-lg border border-zinc-200 dark:border-zinc-800 px-3 py-1.5">
                      <Search className="w-4 h-4 text-zinc-400 shrink-0" />
                      <input
                        placeholder="Buscar por número, cliente, serviço/produto..."
                        value={detailsSearchQuery}
                        onChange={(e) => setDetailsSearchQuery(e.target.value)}
                        className="bg-transparent border-none outline-none text-sm w-full text-zinc-700 dark:text-zinc-200 placeholder-zinc-400 dark:placeholder-zinc-500"
                      />
                    </div>
                    
                    <div className="flex items-center justify-between sm:justify-start gap-4 text-sm font-semibold bg-[#EAF0EE] dark:bg-[#1E2E2A] text-[#3A4F4A] dark:text-[#EAF0EE] px-3.5 py-2.5 rounded-lg w-full lg:w-auto">
                      {(() => {
                        const filtered = getCaixaDetailsFiltered();
                        return (
                          <>
                            <span>Total: <b>{filtered.length}</b> pagamentos</span>
                            <span className="w-px h-3 bg-[#84A59D]/30" />
                            <span>Soma: <b>{fmtBRL(Number(filtered.reduce((acc, p) => acc + (Number(p.valor) || 0), 0).toFixed(2)))}</b></span>
                          </>
                        );
                      })()}
                    </div>
                  </div>

                  {/* Payment details: compact table on desktop and readable cards on phones. */}
                  <div className="flex-1 min-h-0 overflow-y-auto my-0 sm:my-3 border-x-0 sm:border-x border-zinc-200 dark:border-zinc-800 sm:rounded-lg custom-scrollbar">
                    {(() => {
                      const filtered = getCaixaDetailsFiltered();
                      if (filtered.length === 0) {
                        return <div className="text-zinc-400 p-8 sm:p-12 text-center text-sm">Nenhum pagamento encontrado com os filtros aplicados.</div>;
                      }

                      return (
                        <>
                          <div className="hidden md:block overflow-x-auto">
                            <table className="w-full min-w-[1120px] text-sm text-left border-collapse">
                              <thead className="sticky top-0 z-10 bg-zinc-50 dark:bg-zinc-850 text-zinc-600 dark:text-zinc-300 border-b border-zinc-200 dark:border-zinc-800 font-semibold uppercase tracking-wider text-xs">
                                <tr>
                                  <th className="px-4 py-3">Data da operação</th>
                                  <th className="px-4 py-3">Operação</th>
                                  <th className="px-4 py-3">Cliente</th>
                                  <th className="px-4 py-3">Item / profissional</th>
                                  <th className="px-4 py-3">Recebido por</th>
                                  <th className="px-4 py-3">Forma</th>
                                  <th className="px-4 py-3 text-right">Valores</th>
                                  <th className="px-4 py-3 text-center">Status</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-zinc-150 dark:divide-zinc-800 text-zinc-650 dark:text-zinc-300">
                                {filtered.map((p) => (
                                  <tr key={p.id} className="align-top hover:bg-zinc-50/70 dark:hover:bg-zinc-800/30 transition-colors">
                                    <td className="px-4 py-3 whitespace-nowrap">
                                      <div className="font-medium text-zinc-750 dark:text-zinc-200">{formatAgendaDateTime(p.data_hora)}</div>
                                      <div className="mt-1 text-xs text-zinc-500">Pagamento lançado {formatAgendaDateTime(p.data_pagamento)}</div>
                                    </td>
                                    <td className="px-4 py-3 whitespace-nowrap">
                                      <span className={`inline-flex px-2 py-1 rounded text-xs font-bold uppercase ${p.tipo === 'servico' ? 'bg-blue-50 text-blue-600 border border-blue-200 dark:bg-blue-950/20 dark:text-blue-400 dark:border-blue-800/30' : p.tipo === 'venda' ? 'bg-amber-50 text-amber-600 border border-amber-200 dark:bg-amber-950/20 dark:text-amber-400 dark:border-amber-800/30' : 'bg-zinc-100 text-zinc-600 border border-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700'}`}>
                                        {p.tipo === 'servico' ? 'Serviço' : p.tipo === 'venda' ? 'Venda' : 'Outro'}
                                      </span>
                                      <div className="mt-1.5 font-bold text-zinc-800 dark:text-zinc-100 text-sm">{p.numero}</div>
                                    </td>
                                    <td className="px-4 py-3 max-w-[180px] font-medium text-zinc-800 dark:text-zinc-200">{p.cliente || 'Consumidor'}</td>
                                    <td className="px-4 py-3 max-w-[240px]">
                                      <div className="font-medium text-zinc-750 dark:text-zinc-200 break-words">{p.itens || '—'}</div>
                                      <div className="mt-1 text-xs text-zinc-500">Profissional: {p.profissional || '—'}</div>
                                    </td>
                                    <td className="px-4 py-3 text-zinc-600 dark:text-zinc-300">{p.usuario_recebimento || 'Não identificado'}</td>
                                    <td className="px-4 py-3 whitespace-nowrap">
                                      <span className="inline-flex px-2.5 py-1.5 bg-zinc-100 border border-zinc-200 text-zinc-700 rounded-md text-xs uppercase font-bold dark:bg-zinc-800 dark:border-zinc-700 dark:text-zinc-200">{getFormaLabel(p.forma_pagamento)}</span>
                                    </td>
                                    <td className="px-4 py-3 text-right whitespace-nowrap">
                                      <div className="grid grid-cols-[auto_auto] gap-x-3 gap-y-1.5 justify-end text-xs text-zinc-600 dark:text-zinc-400">
                                        <span>Recebido</span><span className="font-mono text-zinc-700 dark:text-zinc-300">{fmtBRL(p.valor_recebido || p.valor)}</span>
                                        <span>Troco</span><span className="font-mono text-amber-600">{Number(p.troco) > 0 ? fmtBRL(p.troco) : '—'}</span>
                                        <span>No caixa</span><span className="font-mono font-bold text-[#3A4F4A] dark:text-[#A8C3BC]">{fmtBRL(p.valor)}</span>
                                        <span>Operação</span><span className="font-mono text-zinc-500">{fmtBRL(p.valor_total_operacao || 0)}</span>
                                      </div>
                                    </td>
                                    <td className="px-4 py-3 text-center whitespace-nowrap">
                                      <span className={`inline-flex px-2 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${p.status_operacao === 'concluido' || p.status_operacao === 'pago' ? 'bg-emerald-50 text-emerald-600 border border-emerald-200 dark:bg-emerald-950/20 dark:text-emerald-400 dark:border-emerald-800/30' : p.status_operacao === 'cancelado' ? 'bg-rose-50 text-rose-600 border border-rose-200 dark:bg-rose-950/20 dark:text-rose-400 dark:border-rose-800/30' : 'bg-amber-50 text-amber-600 border border-amber-200 dark:bg-amber-950/20 dark:text-amber-400 dark:border-amber-800/30'}`}>
                                        {p.status_operacao === 'concluido' ? 'Concluído' : p.status_operacao === 'pago' ? 'Pago' : p.status_operacao || '—'}
                                      </span>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>

                          <div className="md:hidden space-y-3 p-3">
                            {filtered.map((p) => (
                              <article key={p.id} className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3.5 shadow-sm">
                                <div className="flex items-start justify-between gap-3">
                                  <div className="min-w-0">
                                    <div className="font-semibold text-sm text-zinc-800 dark:text-zinc-100">{formatAgendaDateTime(p.data_hora)}</div>
                                    <div className="mt-1 text-xs text-zinc-500">Pagamento lançado {formatAgendaDateTime(p.data_pagamento)}</div>
                                  </div>
                                  <div className="shrink-0 text-right">
                                    <div className="text-xs uppercase tracking-wide text-zinc-500">No caixa</div>
                                    <div className="font-mono text-lg font-bold text-[#3A4F4A] dark:text-[#A8C3BC]">{fmtBRL(p.valor)}</div>
                                  </div>
                                </div>
                                <div className="mt-3 flex items-center justify-between gap-2 border-t border-zinc-100 dark:border-zinc-800 pt-3">
                                  <div className="min-w-0">
                                    <div className="font-semibold text-zinc-800 dark:text-zinc-100 truncate">{p.cliente || 'Consumidor'}</div>
                                    <div className="text-xs text-zinc-500">{p.numero}</div>
                                  </div>
                                  <div className="flex shrink-0 items-center gap-1.5">
                                    <span className={`px-2 py-1 rounded-md text-[11px] font-bold uppercase ${p.tipo === 'servico' ? 'bg-blue-50 text-blue-600 dark:bg-blue-950/30 dark:text-blue-400' : p.tipo === 'venda' ? 'bg-amber-50 text-amber-600 dark:bg-amber-950/30 dark:text-amber-400' : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300'}`}>{p.tipo === 'servico' ? 'Serviço' : p.tipo === 'venda' ? 'Venda' : 'Outro'}</span>
                                    <span className={`px-2 py-1 rounded-md text-[9px] font-bold ${p.status_operacao === 'concluido' || p.status_operacao === 'pago' ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/30 dark:text-emerald-400' : p.status_operacao === 'cancelado' ? 'bg-rose-50 text-rose-600 dark:bg-rose-950/30 dark:text-rose-400' : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300'}`}>{p.status_operacao === 'concluido' ? 'Concluído' : p.status_operacao === 'pago' ? 'Pago' : p.status_operacao || '—'}</span>
                                  </div>
                                </div>
                                <div className="mt-3 text-sm text-zinc-700 dark:text-zinc-300 break-words">{p.itens || '—'}</div>
                                <div className="mt-1 text-xs text-zinc-500">Profissional: {p.profissional || '—'}</div>
                                <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
                                  <div className="rounded-lg bg-zinc-50 dark:bg-zinc-800/70 p-2.5">
                                    <div className="text-xs text-zinc-500">Recebido por</div>
                                    <div className="mt-0.5 font-medium text-zinc-800 dark:text-zinc-200 break-words">{p.usuario_recebimento || 'Não identificado'}</div>
                                  </div>
                                  <div className="rounded-lg bg-zinc-50 dark:bg-zinc-800/70 p-2.5">
                                    <div className="text-xs text-zinc-500">Forma de pagamento</div>
                                    <div className="mt-0.5 font-medium text-zinc-800 dark:text-zinc-200 break-words">{getFormaLabel(p.forma_pagamento)}</div>
                                  </div>
                                </div>
                                <div className="mt-3 grid grid-cols-3 gap-2 border-t border-zinc-100 dark:border-zinc-800 pt-3 text-right">
                                  <div><div className="text-xs text-zinc-500">Recebido</div><div className="mt-1 font-mono text-xs text-zinc-700 dark:text-zinc-300">{fmtBRL(p.valor_recebido || p.valor)}</div></div>
                                  <div><div className="text-xs text-zinc-500">Troco</div><div className="mt-1 font-mono text-xs text-amber-600">{Number(p.troco) > 0 ? fmtBRL(p.troco) : '—'}</div></div>
                                  <div><div className="text-xs text-zinc-500">Total operação</div><div className="mt-1 font-mono text-xs text-zinc-700 dark:text-zinc-300">{fmtBRL(p.valor_total_operacao || 0)}</div></div>
                                </div>
                              </article>
                            ))}
                          </div>
                        </>
                      );
                    })()}
                  </div>

                  <DialogFooter className="shrink-0 p-3 sm:p-0 sm:pt-3 border-t border-zinc-150 dark:border-zinc-800 flex items-center justify-end">
                    <Button variant="outline" onClick={() => setDetailsForma(null)} className="h-9 text-xs font-semibold">
                      Fechar
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </div>
          )}
        </TabsContent>

        <TabsContent value="cartoes">
          {!cartoes ? (
            <div className="text-zinc-400 p-8 text-center font-medium">Carregando...</div>
          ) : (
            <div className="space-y-4 sm:space-y-6 cartoes-report">
              <div className="flex justify-end no-print">
                <Button onClick={() => window.print()} variant="outline" size="sm" className="h-9">
                  <Printer className="w-4 h-4 mr-1.5" /> Imprimir / Salvar PDF
                </Button>
              </div>
              {/* Cards de Resumo */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
                <div className="p-3.5 sm:p-6 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl sm:rounded-2xl shadow-sm">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-[10px] sm:text-xs uppercase font-bold text-zinc-400 dark:text-zinc-500 block">Faturamento Bruto</span>
                      <span className="text-xl sm:text-2xl font-black font-display text-zinc-800 dark:text-zinc-100 mt-1 block">
                        {fmtBRL(cartoes.totais?.bruto || 0)}
                      </span>
                    </div>
                    <div className="p-2.5 sm:p-3 bg-zinc-50 dark:bg-zinc-850 rounded-xl text-zinc-500 dark:text-zinc-400">
                      <Banknote className="w-4 h-4 sm:w-5 sm:h-5" />
                    </div>
                  </div>
                </div>

                <div className="p-3.5 sm:p-6 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl sm:rounded-2xl shadow-sm border-l-4 border-l-rose-500">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-[10px] sm:text-xs uppercase font-bold text-rose-500 block">Taxas Cobradas</span>
                      <span className="text-xl sm:text-2xl font-black font-display text-rose-600 dark:text-rose-400 mt-1 block">
                        - {fmtBRL(cartoes.totais?.taxa || 0)}
                      </span>
                    </div>
                    <div className="p-2.5 sm:p-3 bg-rose-50 dark:bg-rose-950/20 rounded-xl text-rose-500">
                      <TrendingDown className="w-4 h-4 sm:w-5 sm:h-5" />
                    </div>
                  </div>
                </div>

                <div className="p-3.5 sm:p-6 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl sm:rounded-2xl shadow-sm border-l-4 border-l-[#84A59D]">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-[10px] sm:text-xs uppercase font-bold text-[#84A59D] block">Faturamento Líquido</span>
                      <span className="text-xl sm:text-2xl font-black font-display text-[#3A4F4A] dark:text-[#EAF0EE] mt-1 block">
                        {fmtBRL(cartoes.totais?.liquido || 0)}
                      </span>
                    </div>
                    <div className="p-2.5 sm:p-3 bg-[#EAF0EE] dark:bg-[#1E2D2A] rounded-xl text-[#84A59D]">
                      <TrendingUp className="w-4 h-4 sm:w-5 sm:h-5" />
                    </div>
                  </div>
                </div>
              </div>

              {/* Tabela de Custos Comparativos por Adquirente */}
              <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl sm:rounded-2xl p-4 sm:p-5 shadow-sm">
                <h4 className="font-display text-xs sm:text-sm font-bold text-zinc-800 dark:text-zinc-100 mb-3 sm:mb-4 flex items-center gap-1.5">
                  📊 Comparativo de Custos por Adquirente (Maquineta)
                </h4>
                <div className="overflow-x-auto">
                  <table className="mobile-record-table w-full text-xs text-left min-w-[550px]">
                    <thead>
                      <tr className="border-b border-zinc-100 dark:border-zinc-800 text-zinc-400 font-bold uppercase tracking-wider">
                        <th className="pb-3 font-semibold">Adquirente</th>
                        <th className="pb-3 text-right font-semibold">Faturamento Bruto</th>
                        <th className="pb-3 text-right font-semibold">Taxas Pagas</th>
                        <th className="pb-3 text-right font-semibold">Recebimento Líquido</th>
                        <th className="pb-3 text-right font-semibold">Custo Médio %</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-50 dark:divide-zinc-850">
                      {(cartoes.por_adquirente || []).map((adq, idx) => {
                        const custoMedio = adq.bruto > 0 ? ((adq.taxas / adq.bruto) * 100).toFixed(2) : "0.00";
                        return (
                          <tr key={idx} className="hover:bg-zinc-50/50 dark:hover:bg-zinc-950/20 transition-colors">
                            <td data-label="Adquirente" className="py-3.5 font-medium text-zinc-800 dark:text-zinc-200">{adq.adquirente}</td>
                            <td data-label="Faturamento Bruto" className="py-3.5 text-right font-mono text-zinc-700 dark:text-zinc-300">{fmtBRL(adq.bruto)}</td>
                            <td data-label="Taxas Pagas" className="py-3.5 text-right font-mono text-rose-500 font-medium">-{fmtBRL(adq.taxas)}</td>
                            <td data-label="Recebimento Líquido" className="py-3.5 text-right font-mono text-emerald-600 dark:text-emerald-400 font-semibold">{fmtBRL(adq.liquido)}</td>
                            <td data-label="Custo Médio %" className="py-3.5 text-right font-mono font-medium text-zinc-500">{custoMedio}%</td>
                          </tr>
                        );
                      })}
                      {(cartoes.por_adquirente || []).length === 0 && (
                        <tr>
                          <td colSpan={5} className="py-8 text-center text-zinc-400">Nenhum dado consolidado no período.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Tabela de Transações Detalhadas */}
              <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl sm:rounded-2xl p-4 sm:p-5 shadow-sm">
                <h4 className="font-display text-xs sm:text-sm font-bold text-zinc-800 dark:text-zinc-100 mb-3 sm:mb-4 flex items-center gap-1.5">
                  💳 Extrato Analítico de Transações
                </h4>
                <div className="overflow-x-auto cartoes-transactions-screen-table">
                  <table className="mobile-record-table w-full text-xs text-left min-w-[950px]">
                    <thead>
                      <tr className="border-b border-zinc-100 dark:border-zinc-800 text-zinc-400 font-bold uppercase tracking-wider">
                        <th className="px-3 pb-3 font-semibold w-[140px]">Data / Hora</th>
                        <th className="px-3 pb-3 font-semibold w-[95px]">Origem</th>
                        <th className="px-3 pb-3 font-semibold w-[80px]">Tipo</th>
                        <th className="px-3 pb-3 font-semibold w-[90px]">Bandeira</th>
                        <th className="px-3 pb-3 font-semibold min-w-[110px]">Adquirente</th>
                        <th className="px-3 pb-3 font-semibold min-w-[130px]">Forma de Pagamento</th>
                        <th className="px-3 pb-3 text-center font-semibold w-[70px]">Parcelas</th>
                        <th className="px-3 pb-3 text-right font-semibold w-[70px]">Taxa %</th>
                        <th className="px-3 pb-3 text-right font-semibold w-[105px]">Valor Bruto</th>
                        <th className="px-3 pb-3 text-right font-semibold w-[105px]">Taxa Cobrada</th>
                        <th className="px-3 pb-3 text-right font-semibold w-[105px]">Valor Líquido</th>
                        <th className="px-3 pb-3 text-right font-semibold w-[130px]">Previsão Recebimento</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800 text-zinc-650 dark:text-zinc-350">
                      {(cartoes.transacoes || []).map((t, idx) => {
                        const dataPrev = t.data_recebimento_prevista ? formatAgendaDate(t.data_recebimento_prevista) : "-";
                        return (
                          <tr key={idx} className="hover:bg-zinc-50/50 dark:hover:bg-zinc-950/20 transition-colors">
                            <td data-label="Data / Hora" className="px-3 py-4 text-zinc-500 dark:text-zinc-400 font-mono whitespace-nowrap">{fmtDT(t.data_venda)}</td>
                            <td data-label="Origem" className="px-3 py-4 text-zinc-500 dark:text-zinc-400 font-mono whitespace-nowrap">{t.origem_identificador || "—"}</td>
                            <td data-label="Tipo" className="px-3 py-4">
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                                t.tipo_cartao === 'credito' 
                                  ? 'bg-indigo-55 bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-950/20 dark:text-indigo-400' 
                                  : 'bg-teal-55 bg-teal-50 text-teal-700 border border-teal-200 dark:bg-teal-950/20 dark:text-teal-400'
                              }`}>
                                {t.tipo_cartao === 'credito' ? 'Crédito' : 'Débito'}
                              </span>
                            </td>
                            <td data-label="Bandeira" className="px-3 py-4">
                              {t.bandeira ? (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border border-zinc-200">
                                  {t.bandeira}
                                </span>
                              ) : (
                                <span className="text-zinc-400">—</span>
                              )}
                            </td>
                            <td data-label="Adquirente" className="px-3 py-4 text-zinc-600 dark:text-zinc-300 font-medium whitespace-nowrap">{t.adquirente_nome}</td>
                            <td data-label="Forma de Pagamento" className="px-3 py-4 font-medium text-zinc-850 dark:text-zinc-150 whitespace-nowrap">{t.forma_pagamento_label}</td>
                            <td data-label="Parcelas" className="px-3 py-4 text-center font-mono text-zinc-650 dark:text-zinc-400">{t.parcelas ? `${t.parcelas}x` : "-"}</td>
                            <td data-label="Taxa %" className="px-3 py-4 text-right font-mono text-zinc-500">{t.taxa_percentual !== null ? `${t.taxa_percentual}%` : "-"}</td>
                            <td data-label="Valor Bruto" className="px-3 py-4 text-right font-mono font-semibold text-zinc-750 dark:text-zinc-200">{fmtBRL(t.valor_bruto)}</td>
                            <td data-label="Taxa Cobrada" className="px-3 py-4 text-right font-mono text-rose-500 font-medium">-{fmtBRL(t.taxa_valor)}</td>
                            <td data-label="Valor Líquido" className="px-3 py-4 text-right font-mono text-emerald-600 dark:text-emerald-400 font-bold">{fmtBRL(t.valor_liquido)}</td>
                            <td data-label="Previsão Recebimento" className="px-3 py-4 text-right font-mono text-zinc-500">{dataPrev}</td>
                          </tr>
                        );
                      })}
                      {(cartoes.transacoes || []).length === 0 && (
                        <tr>
                          <td colSpan={12} className="py-8 text-center text-zinc-400">Nenhuma transação encontrada no período.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
                <div className="cartoes-transactions-print-table">
                  <table className="w-full text-left">
                    <thead>
                      <tr>
                        <th>Data / hora</th>
                        <th>Origem</th>
                        <th>Tipo / bandeira</th>
                        <th>Adquirente</th>
                        <th>Forma de pagamento</th>
                        <th>Parcelas / taxa</th>
                        <th>Valor bruto</th>
                        <th>Taxa cobrada</th>
                        <th>Valor líquido</th>
                        <th>Previsão de recebimento</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(cartoes.transacoes || []).map((t, idx) => (
                        <tr key={idx}>
                          <td>{fmtDT(t.data_venda)}</td>
                          <td>{t.origem_identificador || "—"}</td>
                          <td>{t.tipo_cartao === "credito" ? "Crédito" : "Débito"}<br />{t.bandeira || "—"}</td>
                          <td>{t.adquirente_nome || "—"}</td>
                          <td>{t.forma_pagamento_label || "—"}</td>
                          <td>{t.parcelas ? `${t.parcelas}x` : "—"}<br />{t.taxa_percentual !== null && t.taxa_percentual !== undefined ? `${t.taxa_percentual}%` : "—"}</td>
                          <td>{fmtBRL(t.valor_bruto)}</td>
                          <td>-{fmtBRL(t.taxa_valor)}</td>
                          <td>{fmtBRL(t.valor_liquido)}</td>
                          <td>{t.data_recebimento_prevista ? formatAgendaDate(t.data_recebimento_prevista) : "—"}</td>
                        </tr>
                      ))}
                      {(cartoes.transacoes || []).length === 0 && (
                        <tr><td colSpan={10} className="py-3 text-center">Nenhuma transação encontrada no período.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </TabsContent>

        <TabsContent value="produtos">
          {!produtos ? <div className="text-zinc-400 p-8 text-center">Carregando...</div> : (
            (() => {
              // 1. Calcular a lista filtrada no cliente baseado na busca e ordenação
              const rawVendas = produtos.vendas || [];
              
              const filteredVendas = rawVendas
                .filter(v => {
                  if (!searchQuery) return true;
                  const query = searchQuery.toLowerCase();
                  const numStr = v.numero_venda ? String(v.numero_venda).padStart(6, '0') : '';
                  const formattedNum = v.numero_venda ? `${numStr} | V`.toLowerCase() : '';
                  return (
                    v.produto_nome.toLowerCase().includes(query) ||
                    (v.colaborador_nome || "").toLowerCase().includes(query) ||
                    (v.cliente_nome || "").toLowerCase().includes(query) ||
                    (v.categoria || "").toLowerCase().includes(query) ||
                    numStr.includes(query) ||
                    formattedNum.includes(query)
                  );
                })
                .sort((a, b) => {
                  let valA = a[sortField];
                  let valB = b[sortField];
                  
                  if (typeof valA === "string") {
                    valA = valA.toLowerCase();
                    valB = valB.toLowerCase();
                  }
                  
                  if (valA < valB) return sortDirection === "asc" ? -1 : 1;
                  if (valA > valB) return sortDirection === "asc" ? 1 : -1;
                  return 0;
                });

              // 2. Calcular totais dinâmicos baseados na lista filtrada
              const totalFaturamento = produtos.totais?.total_faturamento || 0;
              const totalQuantidade = produtos.totais?.total_quantidade || 0;
              const totalCusto = produtos.totais?.total_custo || 0;
              const totalLucro = produtos.totais?.total_lucro || 0;
              const pagination = produtos.pagination || { page: produtosPage, limit: REPORT_PAGE_SIZE, total: filteredVendas.length, pages: 1 };
              const activePage = pagination.page || produtosPage;
              const totalPages = pagination.pages || 1;
              const totalRecords = pagination.total || filteredVendas.length;

              // 3. Agrupamentos para o painel lateral de desempenho (breakdowns)
              const porColab = produtos.totais?.por_colaborador || {};
              const porProd = produtos.totais?.por_produto || {};

              const handleSort = (field) => {
                const nextDirection = sortField === field && sortDirection === "asc" ? "desc" : "asc";
                if (sortField === field) {
                  setSortDirection(nextDirection);
                } else {
                  setSortField(field);
                  setSortDirection("desc");
                }
                setProdutosPage(1);
                reload({
                  produtosPage: 1,
                  produtoSortField: field,
                  produtoSortDirection: sortField === field ? nextDirection : "desc"
                });
              };

              const handlePrint = () => {
                window.print();
              };

              return (
                <div className="space-y-6 print-area">
                  {/* Header de Impressão (visível apenas na impressão) */}
                  <div className="hidden print:block legacy-print-header border-b border-zinc-300 pb-4 mb-4">
                    <div className="flex justify-between items-end">
                      <div>
                        {empresa?.nome_fantasia && (
                          <div className="text-xs font-bold uppercase tracking-wider text-[#84A59D] mb-1">{empresa.nome_fantasia}</div>
                        )}
                        <h1 className="text-xl font-bold text-zinc-800">Relatório Executivo de Venda de Produtos</h1>
                        <p className="text-xs text-zinc-500 mt-1">
                          Período selecionado: <b>{formatAgendaDate(from)}</b> até <b>{formatAgendaDate(to)}</b>
                        </p>
                      </div>
                      <div className="text-right text-[10px] text-zinc-400 pb-1">
                        Gerado em: {formatAgendaDateTime(new Date())} | Perfil: Administrador
                      </div>
                    </div>
                  </div>

                  {/* 1. Cards de Totalizadores Gerais */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 print-compact-grid">
                    <div className="bg-white border border-zinc-200 rounded-xl p-5 shadow-sm hover:shadow transition-shadow">
                      <div className="text-xs uppercase tracking-wider text-zinc-400 font-semibold">Receita de Vendas</div>
                      <div className="font-display text-2xl lg:text-3xl font-bold mt-1.5 text-[#3A4F4A]">{fmtBRL(totalFaturamento)}</div>
                      <div className="text-[10px] text-zinc-400 mt-1">Faturamento bruto de produtos</div>
                    </div>

                    <div className="bg-white border border-zinc-200 rounded-xl p-5 shadow-sm hover:shadow transition-shadow">
                      <div className="text-xs uppercase tracking-wider text-zinc-400 font-semibold">Quantidade Vendida</div>
                      <div className="font-display text-2xl lg:text-3xl font-bold mt-1.5 text-zinc-700">
                        {(totalQuantidade || 0).toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 3 })}{" "}
                        <span className="text-xs font-normal text-zinc-400">itens</span>
                      </div>
                      <div className="text-[10px] text-zinc-400 mt-1">
                        Média de {((totalQuantidade || 0) / Math.max(1, filteredVendas.length)).toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 1 })} itens por venda
                      </div>
                    </div>

                    <div className="bg-white border border-zinc-200 rounded-xl p-5 shadow-sm hover:shadow transition-shadow">
                      <div className="text-xs uppercase tracking-wider text-zinc-400 font-semibold">Custo de Mercadoria (CMV)</div>
                      <div className="font-display text-2xl lg:text-3xl font-bold mt-1.5 text-rose-600">{fmtBRL(totalCusto)}</div>
                      <div className="text-[10px] text-zinc-400 mt-1">Custo de aquisição unitário</div>
                    </div>

                    <div className="bg-white border border-zinc-200 rounded-xl p-5 shadow-sm hover:shadow transition-shadow">
                      <div className="text-xs uppercase tracking-wider text-zinc-400 font-semibold">Lucro Bruto Operacional</div>
                      <div className="font-display text-2xl lg:text-3xl font-bold mt-1.5 text-emerald-600">{fmtBRL(totalLucro)}</div>
                      <div className="text-[10px] text-zinc-400 mt-1">Margem: {totalFaturamento > 0 ? ((totalLucro / totalFaturamento) * 100).toFixed(1) : 0}%</div>
                    </div>
                  </div>

                  {/* 2. Barra de Pesquisa e Impressão */}
                  <div className="flex flex-wrap items-center justify-between gap-4 bg-zinc-50 border border-zinc-200 rounded-xl p-3 no-print">
                    <div className="flex items-center gap-2 max-w-sm w-full bg-white rounded-lg border border-zinc-200 px-3 py-1.5">
                      <Search className="w-4 h-4 text-zinc-400 shrink-0" />
                      <input
                        placeholder="Buscar por produto, cliente, profissional..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="bg-transparent border-none outline-none text-xs w-full text-zinc-700 placeholder-zinc-400"
                      />
                    </div>
                    <Button onClick={handlePrint} className="bg-[#84A59D] hover:bg-[#6F9189] text-white flex items-center gap-1.5 h-9 text-xs font-semibold shadow-sm">
                      <Printer className="w-4 h-4" /> Imprimir Relatório
                    </Button>
                  </div>

                  {/* 3. Grid de Tabela de Vendas e Breakdowns */}
                  {filteredVendas.length === 0 ? (
                    <div className="bg-white border border-dashed border-zinc-200 rounded-xl p-12 text-center text-zinc-400 shadow-sm print-full-width">
                      Nenhuma venda encontrada com os filtros e busca aplicados.
                    </div>
                  ) : (
                    <div className="space-y-6 print-full-width">
                      {/* Tabela de Vendas (Ocupa 100% da Largura da Tela) */}
                      <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden shadow-sm">
                        <div className="px-5 py-4 border-b border-zinc-100 flex items-center justify-between no-print">
                          <span className="font-semibold text-zinc-700 text-sm">Registros de Vendas ({filteredVendas.length})</span>
                          <span className="text-xs text-zinc-400 font-semibold bg-zinc-100 text-zinc-500 px-2 py-0.5 rounded">
                            Role para o lado se necessário ↔ • Clique no cabeçalho para ordenar
                          </span>
                        </div>
                        
                        {/* Wrapper de Scroll Horizontal customizado e limpo */}
                        <div className="overflow-x-auto w-full custom-scrollbar">
                          <table className="w-full text-xs min-w-[1000px] table-layout-fixed">
                            <thead className="bg-zinc-50 text-zinc-500 border-b border-zinc-200 font-semibold uppercase tracking-wider text-[10px]">
                              <tr>
                                <th 
                                  onClick={() => handleSort("data_venda")} 
                                  className="px-4 py-3 text-left cursor-pointer hover:bg-zinc-100 transition-colors select-none w-[110px]"
                                >
                                  <div className="flex items-center gap-1">
                                    <span>Data</span>
                                    <ArrowUpDown className="w-3 h-3 text-zinc-400" />
                                  </div>
                                </th>
                                <th 
                                  onClick={() => handleSort("produto_nome")} 
                                  className="px-4 py-3 text-left cursor-pointer hover:bg-zinc-100 transition-colors select-none min-w-[180px]"
                                >
                                  <div className="flex items-center gap-1">
                                    <span>Produto</span>
                                    <ArrowUpDown className="w-3 h-3 text-zinc-400" />
                                  </div>
                                </th>
                                <th className="px-4 py-3 text-left min-w-[140px]">Cliente</th>
                                <th className="px-4 py-3 text-left min-w-[140px]">Responsável</th>
                                <th 
                                  onClick={() => handleSort("quantidade")} 
                                  className="px-4 py-3 text-right cursor-pointer hover:bg-zinc-100 transition-colors select-none w-[80px]"
                                >
                                  <div className="flex items-center gap-1 justify-end">
                                    <span>Qtd</span>
                                    <ArrowUpDown className="w-3 h-3 text-zinc-400" />
                                  </div>
                                </th>
                                <th className="px-4 py-3 text-right w-[100px]">Unitário</th>
                                <th 
                                  onClick={() => handleSort("valor_total")} 
                                  className="px-4 py-3 text-right cursor-pointer hover:bg-zinc-100 transition-colors select-none w-[110px]"
                                >
                                  <div className="flex items-center gap-1 justify-end">
                                    <span>Total</span>
                                    <ArrowUpDown className="w-3 h-3 text-zinc-400" />
                                  </div>
                                </th>
                                <th className="px-4 py-3 text-center no-print w-[120px]">Forma</th>
                                <th className="px-4 py-3 text-center w-[90px]">Status</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-zinc-100 text-zinc-600 font-medium">
                              {filteredVendas.map((v) => (
                                <tr key={v.id} className="hover:bg-zinc-50/50 transition-colors">
                                  <td className="px-4 py-3 whitespace-nowrap">
                                    {formatAgendaDate(v.data_venda)}
                                  </td>
                                  <td className="px-4 py-3">
                                    <div className="font-semibold text-zinc-800">{v.produto_nome}</div>
                                    <div className="text-[10px] text-zinc-400 font-normal flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                      <span className="flex items-center gap-1"><Tag className="w-3 h-3" /> {v.categoria}</span>
                                      {v.numero_venda && (
                                        <span className="font-mono text-zinc-400 font-normal">• {String(v.numero_venda).padStart(6, "0")} | V</span>
                                      )}
                                    </div>
                                  </td>
                                  <td className="px-4 py-3 font-normal text-zinc-700 whitespace-nowrap">
                                    {v.cliente_nome}
                                  </td>
                                  <td className="px-4 py-3 font-normal text-zinc-500 whitespace-nowrap">
                                    {v.colaborador_nome}
                                  </td>
                                  <td className="px-4 py-3 text-right font-mono text-zinc-800">
                                    {(v.quantidade || 0).toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 3 })}
                                  </td>
                                  <td className="px-4 py-3 text-right font-mono font-normal">
                                    {fmtBRL(v.valor_unitario)}
                                  </td>
                                  <td className="px-4 py-3 text-right font-mono font-semibold text-[#3A4F4A]">
                                    {fmtBRL(v.valor_total)}
                                  </td>
                                  <td className="px-4 py-3 text-center no-print">
                                    <div className="flex justify-center gap-1 flex-wrap">
                                      {v.formas_pagamento.length > 0 ? (
                                        v.formas_pagamento.map(f => (
                                          <span key={f} className="px-1.5 py-0.5 bg-zinc-100 border border-zinc-200 text-zinc-600 rounded text-[9px] uppercase font-bold">
                                            {getFormaLabel(f)}
                                          </span>
                                        ))
                                      ) : (
                                        <span className="text-zinc-400 text-[10px]">-</span>
                                      )}
                                    </div>
                                  </td>
                                  <td className="px-4 py-3 text-center">
                                    <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider ${
                                      v.status === "pago"
                                        ? "bg-emerald-50 text-emerald-600 border border-emerald-200"
                                        : "bg-amber-50 text-amber-600 border border-amber-200"
                                    }`}>
                                      {v.status}
                                    </span>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>

                      {/* Painéis de Resumo e Breakdowns posicionados lado a lado no rodapé (2 colunas) */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {/* Por Colaborador */}
                        <div className="bg-white border border-zinc-200 rounded-xl p-5 shadow-sm">
                          <h4 className="text-sm font-semibold text-zinc-700 mb-3 pb-2 border-b border-zinc-100 flex items-center gap-1.5">
                            <User className="w-4 h-4 text-[#84A59D]" /> Vendas por Profissional
                          </h4>
                          {Object.keys(porColab).length === 0 ? (
                            <p className="text-xs text-zinc-400 text-center py-4">Sem dados disponíveis</p>
                          ) : (
                            <div className="space-y-3">
                              {Object.entries(porColab)
                                .sort((a, b) => b[1] - a[1])
                                .map(([name, val]) => (
                                  <div key={name} className="flex items-center justify-between text-xs py-1">
                                    <span className="text-zinc-600 font-semibold">{name}</span>
                                    <span className="font-semibold text-zinc-800 font-mono">{fmtBRL(val)}</span>
                                  </div>
                                ))}
                            </div>
                          )}
                        </div>

                        {/* Por Produto */}
                        <div className="bg-white border border-zinc-200 rounded-xl p-5 shadow-sm">
                          <h4 className="text-sm font-semibold text-zinc-700 mb-3 pb-2 border-b border-zinc-100 flex items-center gap-1.5">
                            <Package className="w-4 h-4 text-[#84A59D]" /> Vendas por Produto
                          </h4>
                          {Object.keys(porProd).length === 0 ? (
                            <p className="text-xs text-zinc-400 text-center py-4">Sem dados disponíveis</p>
                          ) : (
                            <div className="space-y-3">
                              {Object.entries(porProd)
                                .sort((a, b) => b[1] - a[1])
                                .slice(0, 8) // Mostrar top 8 produtos
                                .map(([name, val]) => (
                                  <div key={name} className="flex items-center justify-between text-xs py-1">
                                    <span className="text-zinc-600 font-semibold truncate max-w-[150px]">{name}</span>
                                    <span className="font-semibold text-zinc-800 font-mono">{fmtBRL(val)}</span>
                                  </div>
                                ))}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })()
          )}
        </TabsContent>

        <TabsContent value="servicos">
          {!servicos ? <div className="text-zinc-400 p-8 text-center">Carregando...</div> : (
            (() => {
              // 1. Calcular a lista filtrada no cliente baseado na busca e ordenação
              const rawServicos = servicos.servicos || [];
              
              const filteredServicos = rawServicos
                .filter(s => {
                  if (!searchQueryServico) return true;
                  const query = searchQueryServico.toLowerCase();
                  const numStr = s.agendamento_numero ? String(s.agendamento_numero).padStart(6, '0') : '';
                  const formattedNum = s.agendamento_numero ? `${numStr} | S`.toLowerCase() : '';
                  return (
                    s.servico_nome.toLowerCase().includes(query) ||
                    (s.colaborador_nome || "").toLowerCase().includes(query) ||
                    (s.auxiliar_nome || "").toLowerCase().includes(query) ||
                    (s.cliente_nome || "").toLowerCase().includes(query) ||
                    numStr.includes(query) ||
                    formattedNum.includes(query)
                  );
                })
                .sort((a, b) => {
                  let valA = a[sortFieldServico];
                  let valB = b[sortFieldServico];
                  
                  if (typeof valA === "string") {
                    valA = valA.toLowerCase();
                    valB = valB.toLowerCase();
                  }
                  
                  if (valA < valB) return sortDirectionServico === "asc" ? -1 : 1;
                  if (valA > valB) return sortDirectionServico === "asc" ? 1 : -1;
                  return 0;
                });

              // 2. Calcular totais dinâmicos baseados na lista filtrada
              const totalFaturamento = Number(filteredServicos.filter(s => s.status === "concluido").reduce((acc, s) => acc + (Number(s.valor) || 0), 0).toFixed(2));
              const totalQuantidade = filteredServicos.filter(s => s.status === "concluido").length;
              const totalDuracao = filteredServicos.filter(s => s.status === "concluido").reduce((acc, s) => acc + (s.duracao || 0), 0);
              const ticketMedio = totalQuantidade > 0 ? Number((totalFaturamento / totalQuantidade).toFixed(2)) : 0;

              // 3. Agrupamentos para o painel lateral de desempenho (breakdowns)
              const porColab = {};
              const porServ = {};
              filteredServicos.forEach(s => {
                if (s.status !== "concluido") return;
                const cName = s.colaborador_nome || 'Nenhum';
                porColab[cName] = (porColab[cName] || 0) + s.valor;
                
                const sName = s.servico_nome;
                porServ[sName] = (porServ[sName] || 0) + s.valor;
              });

              const handleSort = (field) => {
                if (sortFieldServico === field) {
                  setSortDirectionServico(sortDirectionServico === "asc" ? "desc" : "asc");
                } else {
                  setSortFieldServico(field);
                  setSortDirectionServico("desc");
                }
              };

              const handlePrint = () => {
                window.print();
              };

              return (
                <div className="space-y-6 print-area">
                  {/* Header de Impressão (visível apenas na impressão) */}
                  <div className="hidden print:block legacy-print-header border-b border-zinc-300 pb-4 mb-4">
                    <div className="flex justify-between items-end">
                      <div>
                        {empresa?.nome_fantasia && (
                          <div className="text-xs font-bold uppercase tracking-wider text-[#84A59D] mb-1">{empresa.nome_fantasia}</div>
                        )}
                        <h1 className="text-xl font-bold text-zinc-800">Relatório Executivo de Prestação de Serviços</h1>
                        <p className="text-xs text-zinc-500 mt-1">
                          Período selecionado: <b>{formatAgendaDate(from)}</b> até <b>{formatAgendaDate(to)}</b>
                        </p>
                      </div>
                      <div className="text-right text-[10px] text-zinc-400 pb-1">
                        Gerado em: {formatAgendaDateTime(new Date())} | Perfil: Administrador
                      </div>
                    </div>
                  </div>

                  {/* 1. Cards de Totalizadores Gerais */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 print-compact-grid">
                    <div className="bg-white border border-zinc-200 rounded-xl p-5 shadow-sm hover:shadow transition-shadow">
                      <div className="text-xs uppercase tracking-wider text-zinc-400 font-semibold">Receita de Serviços</div>
                      <div className="font-display text-2xl lg:text-3xl font-bold mt-1.5 text-[#3A4F4A]">{fmtBRL(totalFaturamento)}</div>
                      <div className="text-[10px] text-zinc-400 mt-1">Faturamento bruto de serviços</div>
                    </div>

                    <div className="bg-white border border-zinc-200 rounded-xl p-5 shadow-sm hover:shadow transition-shadow">
                      <div className="text-xs uppercase tracking-wider text-zinc-400 font-semibold">Serviços Executados</div>
                      <div className="font-display text-2xl lg:text-3xl font-bold mt-1.5 text-zinc-700">{totalQuantidade} <span className="text-xs font-normal text-zinc-400">serviços</span></div>
                      <div className="text-[10px] text-zinc-400 mt-1">Total de serviços/procedimentos realizados no período</div>
                    </div>

                    <div className="bg-white border border-zinc-200 rounded-xl p-5 shadow-sm hover:shadow transition-shadow">
                      <div className="text-xs uppercase tracking-wider text-zinc-400 font-semibold">Tempo Total Executado</div>
                      <div className="font-display text-2xl lg:text-3xl font-bold mt-1.5 text-indigo-600 flex items-baseline gap-1">
                        <span>{totalDuracao}</span>
                        <span className="text-xs font-normal text-zinc-400">min</span>
                      </div>
                      <div className="text-[10px] text-zinc-400 mt-1">Equivalente a {(totalDuracao / 60).toFixed(1)} horas de atendimento</div>
                    </div>

                    <div className="bg-white border border-zinc-200 rounded-xl p-5 shadow-sm hover:shadow transition-shadow">
                      <div className="text-xs uppercase tracking-wider text-zinc-400 font-semibold">Ticket Médio por Serviço</div>
                      <div className="font-display text-2xl lg:text-3xl font-bold mt-1.5 text-emerald-600">{fmtBRL(ticketMedio)}</div>
                      <div className="text-[10px] text-zinc-400 mt-1">Valor médio gerado por serviço</div>
                    </div>
                  </div>

                  {/* 2. Barra de Pesquisa e Impressão */}
                  <div className="flex flex-wrap items-center justify-between gap-4 bg-zinc-50 border border-zinc-200 rounded-xl p-3 no-print">
                    <div className="flex items-center gap-2 max-w-sm w-full bg-white rounded-lg border border-zinc-200 px-3 py-1.5">
                      <Search className="w-4 h-4 text-zinc-400 shrink-0" />
                      <input
                        placeholder="Buscar por serviço, cliente, profissional..."
                        value={searchQueryServico}
                        onChange={(e) => setSearchQueryServico(e.target.value)}
                        className="bg-transparent border-none outline-none text-xs w-full text-zinc-700 placeholder-zinc-400"
                      />
                    </div>
                    <Button onClick={handlePrint} className="bg-[#84A59D] hover:bg-[#6F9189] text-white flex items-center gap-1.5 h-9 text-xs font-semibold shadow-sm">
                      <Printer className="w-4 h-4" /> Imprimir Relatório
                    </Button>
                  </div>

                  {/* 3. Grid de Tabela de Serviços e Breakdowns */}
                  {filteredServicos.length === 0 ? (
                    <div className="bg-white border border-dashed border-zinc-200 rounded-xl p-12 text-center text-zinc-400 shadow-sm print-full-width">
                      Nenhum serviço prestado encontrado com os filtros e busca aplicados.
                    </div>
                  ) : (
                    <div className="space-y-6 print-full-width">
                      {/* Tabela de Serviços */}
                      <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden shadow-sm">
                        <div className="px-5 py-4 border-b border-zinc-100 flex items-center justify-between no-print">
                          <span className="font-semibold text-zinc-700 text-sm">Registros de Serviços ({filteredServicos.length})</span>
                          <span className="text-xs text-zinc-400 font-semibold bg-zinc-100 text-zinc-500 px-2 py-0.5 rounded">
                            Role para o lado se necessário ↔ • Clique no cabeçalho para ordenar
                          </span>
                        </div>
                        
                        <div className="overflow-x-auto w-full custom-scrollbar">
                          <table className="w-full text-xs table-auto">
                            <thead className="bg-zinc-50 text-zinc-500 border-b border-zinc-200 font-semibold uppercase tracking-wider text-[10px]">
                              <tr>
                                <th 
                                  onClick={() => handleSort("data_hora")} 
                                  className="px-3 py-3 text-left cursor-pointer hover:bg-zinc-100 transition-colors select-none w-[110px]"
                                >
                                  <div className="flex items-center gap-1">
                                    <span>Data/Hora</span>
                                    <ArrowUpDown className="w-3 h-3 text-zinc-400" />
                                  </div>
                                </th>
                                <th 
                                  onClick={() => handleSort("servico_nome")} 
                                  className="px-3 py-3 text-left cursor-pointer hover:bg-zinc-100 transition-colors select-none"
                                >
                                  <div className="flex items-center gap-1">
                                    <span>Serviço</span>
                                    <ArrowUpDown className="w-3 h-3 text-zinc-400" />
                                  </div>
                                </th>
                                <th className="px-3 py-3 text-left">Cliente</th>
                                <th className="px-3 py-3 text-left">Profissional</th>
                                <th className="px-3 py-3 text-left">Auxiliar</th>
                                <th 
                                  onClick={() => handleSort("duracao")} 
                                  className="px-3 py-3 text-right cursor-pointer hover:bg-zinc-100 transition-colors select-none w-[80px]"
                                >
                                  <div className="flex items-center gap-1 justify-end">
                                    <span>Duração</span>
                                    <ArrowUpDown className="w-3 h-3 text-zinc-400" />
                                  </div>
                                </th>
                                <th 
                                  onClick={() => handleSort("valor")} 
                                  className="px-3 py-3 text-right cursor-pointer hover:bg-zinc-100 transition-colors select-none w-[90px]"
                                >
                                  <div className="flex items-center gap-1 justify-end">
                                    <span>Valor</span>
                                    <ArrowUpDown className="w-3 h-3 text-zinc-400" />
                                  </div>
                                </th>
                                <th className="px-3 py-3 text-center no-print w-[100px]">Forma</th>
                                <th className="px-3 py-3 text-center w-[80px]">Status</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-zinc-100 text-zinc-600 font-medium">
                              {filteredServicos.map((s) => (
                                <tr key={s.id} className="hover:bg-zinc-50/50 transition-colors">
                                  <td className="px-3 py-3 whitespace-nowrap">
                                    {formatAgendaDateTime(s.data_hora)}
                                  </td>
                                  <td className="px-3 py-3">
                                    <div className="font-semibold text-zinc-800">{s.servico_nome}</div>
                                    <div className="text-[10px] font-mono text-zinc-400 font-normal">
                                      {s.agendamento_numero ? `${String(s.agendamento_numero).padStart(6, "0")} | S` : "-"}
                                    </div>
                                  </td>
                                  <td className="px-3 py-3 font-normal text-zinc-700 whitespace-nowrap">
                                    {s.cliente_nome}
                                  </td>
                                  <td className="px-3 py-3 font-normal text-zinc-500 whitespace-nowrap">
                                    {s.colaborador_nome}
                                  </td>
                                  <td className="px-3 py-3 font-normal text-zinc-400 whitespace-nowrap">
                                    {s.auxiliar_nome || <span className="text-zinc-300">-</span>}
                                  </td>
                                  <td className="px-3 py-3 text-right font-mono text-zinc-850">
                                    {s.duracao} min
                                  </td>
                                  <td className="px-3 py-3 text-right font-mono font-semibold text-[#3A4F4A]">
                                    <div>{fmtBRL(s.valor)}</div>
                                    {s.valor_original !== undefined && Number(s.valor_original) !== Number(s.valor) && (
                                      <div className="text-[10px] text-zinc-400 line-through font-normal">
                                        {fmtBRL(s.valor_original)}
                                      </div>
                                    )}
                                  </td>
                                  <td className="px-3 py-3 text-center no-print">
                                    <div className="flex justify-center gap-1 flex-wrap">
                                      {s.formas_pagamento.length > 0 ? (
                                        s.formas_pagamento.map(f => (
                                          <span key={f} className="px-1.5 py-0.5 bg-zinc-100 border border-zinc-200 text-zinc-600 rounded text-[9px] uppercase font-bold">
                                            {getFormaLabel(f)}
                                          </span>
                                        ))
                                      ) : (
                                        <span className="text-zinc-400 text-[10px]">-</span>
                                      )}
                                    </div>
                                  </td>
                                  <td className="px-3 py-3 text-center">
                                    <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider ${
                                      s.status === "concluido"
                                        ? "bg-emerald-50 text-emerald-600 border border-emerald-200"
                                        : s.status === "cancelado"
                                        ? "bg-rose-50 text-rose-600 border border-rose-200"
                                        : "bg-amber-50 text-amber-600 border border-amber-200"
                                    }`}>
                                      {s.status}
                                    </span>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>

                      {/* Painéis de Resumo e Breakdowns posicionados lado a lado no rodapé (2 colunas) */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {/* Por Colaborador */}
                        <div className="bg-white border border-zinc-200 rounded-xl p-5 shadow-sm">
                          <h4 className="text-sm font-semibold text-zinc-700 mb-3 pb-2 border-b border-zinc-100 flex items-center gap-1.5">
                            <User className="w-4 h-4 text-[#84A59D]" /> Serviços por Profissional
                          </h4>
                          {Object.keys(porColab).length === 0 ? (
                            <p className="text-xs text-zinc-400 text-center py-4">Sem dados disponíveis</p>
                          ) : (
                            <div className="space-y-3">
                              {Object.entries(porColab)
                                .sort((a, b) => b[1] - a[1])
                                .map(([name, val]) => (
                                  <div key={name} className="flex items-center justify-between text-xs py-1">
                                    <span className="text-zinc-600 font-semibold">{name}</span>
                                    <span className="font-semibold text-zinc-800 font-mono">{fmtBRL(val)}</span>
                                  </div>
                                ))}
                            </div>
                          )}
                        </div>

                        {/* Por Procedimento */}
                        <div className="bg-white border border-zinc-200 rounded-xl p-5 shadow-sm">
                          <h4 className="text-sm font-semibold text-zinc-700 mb-3 pb-2 border-b border-zinc-100 flex items-center gap-1.5">
                            <Scissors className="w-4 h-4 text-[#84A59D]" /> Serviços por Procedimento
                          </h4>
                          {Object.keys(porServ).length === 0 ? (
                            <p className="text-xs text-zinc-400 text-center py-4">Sem dados disponíveis</p>
                          ) : (
                            <div className="space-y-3">
                              {Object.entries(porServ)
                                .sort((a, b) => b[1] - a[1])
                                .slice(0, 8) // Mostrar top 8 procedimentos
                                .map(([name, val]) => (
                                  <div key={name} className="flex items-center justify-between text-xs py-1">
                                    <span className="text-zinc-600 font-semibold truncate max-w-[150px]">{name}</span>
                                    <span className="font-semibold text-zinc-800 font-mono">{fmtBRL(val)}</span>
                                  </div>
                                ))}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })()
          )}
        </TabsContent>

        <TabsContent value="resultado_consolidado">
          {!resultadoOperacional?.consolidado ? (
            <div className="text-zinc-400 p-8 text-center bg-white border border-zinc-200 rounded-xl">Carregando dados...</div>
          ) : (
            <div className="space-y-6 print-full-width">
              {/* Print Only Header */}
              <div className="hidden print:block legacy-print-header mb-8 border-b-2 border-zinc-900 pb-4">
                <div className="flex justify-between items-end">
                  <div>
                    <h1 className="text-2xl font-bold tracking-tight text-zinc-900">{empresa?.nome_fantasia || "STUDIO APP"}</h1>
                    <p className="text-xs text-zinc-500">Resultado Operacional Consolidado</p>
                  </div>
                  <div className="text-right text-xs text-zinc-500">
                    <div><strong>Período:</strong> {from ? formatAgendaDate(from) : '-'} a {to ? formatAgendaDate(to) : '-'}</div>
                    <div><strong>Gerado em:</strong> {formatAgendaDateTime(new Date())}</div>
                  </div>
                </div>
              </div>

              {/* Overview Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
                <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl sm:rounded-2xl p-3.5 sm:p-5 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] sm:text-xs font-bold text-zinc-400 dark:text-zinc-500 uppercase tracking-wider">Faturamento Bruto</span>
                    <TrendingUp className="w-4 h-4 sm:w-5 sm:h-5 text-[#84A59D]" />
                  </div>
                  <div className="font-display text-xl sm:text-2xl lg:text-3xl font-bold mt-1.5 text-zinc-800 dark:text-zinc-100">
                    {fmtBRL(resultadoOperacional.consolidado.receita_total)}
                  </div>
                  <p className="text-[10px] text-zinc-500 mt-1">
                    Serviços: {fmtBRL(resultadoOperacional.consolidado.receita_servicos)} | Produtos: {fmtBRL(resultadoOperacional.consolidado.receita_produtos)}
                  </p>
                </div>

                <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl sm:rounded-2xl p-3.5 sm:p-5 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] sm:text-xs font-bold text-zinc-400 dark:text-zinc-500 uppercase tracking-wider">Custos & Deduções</span>
                    <TrendingDown className="w-4 h-4 sm:w-5 sm:h-5 text-rose-500" />
                  </div>
                  <div className="font-display text-xl sm:text-2xl lg:text-3xl font-bold mt-1.5 text-zinc-800 dark:text-zinc-100">
                    {fmtBRL(resultadoOperacional.consolidado.cmv + resultadoOperacional.consolidado.comissoes + resultadoOperacional.consolidado.taxas)}
                  </div>
                  <p className="text-[10px] text-zinc-500 mt-1">
                    CMV/Insumo: {fmtBRL(resultadoOperacional.consolidado.cmv)} | Comissões: {fmtBRL(resultadoOperacional.consolidado.comissoes)} | Taxas: {fmtBRL(resultadoOperacional.consolidado.taxas)}
                  </p>
                </div>

                <div className={`border rounded-xl sm:rounded-2xl p-3.5 sm:p-5 shadow-sm hover:shadow-md transition-all sm:col-span-2 lg:col-span-1 ${
                  resultadoOperacional.consolidado.resultado_operacional >= 0 
                    ? "bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/40" 
                    : "bg-rose-50/50 dark:bg-rose-950/20 border-rose-200 dark:border-rose-800/40"
                }`}>
                  <div className="flex items-center justify-between">
                    <span className={`text-[10px] sm:text-xs font-bold uppercase tracking-wider ${
                      resultadoOperacional.consolidado.resultado_operacional >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
                    }`}>
                      Resultado Operacional
                    </span>
                    {resultadoOperacional.consolidado.resultado_operacional >= 0 ? (
                      <TrendingUp className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <TrendingDown className="w-4 h-4 sm:w-5 sm:h-5 text-rose-600 dark:text-rose-400" />
                    )}
                  </div>
                  <div className={`font-display text-xl sm:text-2xl lg:text-3xl font-black mt-1.5 ${
                    resultadoOperacional.consolidado.resultado_operacional >= 0 ? "text-emerald-700 dark:text-emerald-300" : "text-rose-700 dark:text-rose-300"
                  }`}>
                    {fmtBRL(resultadoOperacional.consolidado.resultado_operacional)}
                  </div>
                  <p className="text-[10px] text-zinc-500 mt-1">
                    Margem Operacional: {(resultadoOperacional.consolidado.margem_operacional || 0).toFixed(2)}%
                  </p>
                </div>
              </div>

              {/* Detailed Breakdown */}
              <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-6 space-y-4 shadow-sm">
                <div className="flex justify-between items-center border-b border-zinc-100 dark:border-zinc-800 pb-3">
                  <h3 className="font-display text-lg font-medium text-zinc-800 dark:text-zinc-100">Resultado Operacional Consolidado</h3>
                  <div className="flex gap-2 no-print">
                    <Button 
                      onClick={() => window.print()}
                      variant="outline" 
                      size="sm"
                      className="text-xs h-8 text-zinc-650 hover:text-zinc-800 border-zinc-200 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-800"
                    >
                      <Printer className="w-4 h-4 mr-1.5" /> Exportar PDF
                    </Button>
                    <Button 
                      onClick={() => handleExport('csv', 'Resultado_Consolidado', ['Métrica', 'Valor'], ['metric', 'value'], [
                        { metric: 'Receita de Serviços', value: resultadoOperacional.consolidado.receita_servicos },
                        { metric: 'Receita de Produtos', value: resultadoOperacional.consolidado.receita_produtos },
                        { metric: 'Faturamento Bruto', value: resultadoOperacional.consolidado.receita_total },
                        { metric: 'CMV e Insumos', value: resultadoOperacional.consolidado.cmv },
                        { metric: 'Comissões', value: resultadoOperacional.consolidado.comissoes },
                        { metric: 'Taxas Financeiras', value: resultadoOperacional.consolidado.taxas },
                        { metric: 'Resultado Operacional', value: resultadoOperacional.consolidado.resultado_operacional },
                        { metric: 'Margem Operacional (%)', value: resultadoOperacional.consolidado.margem_operacional }
                      ])}
                      variant="outline" 
                      size="sm"
                      className="text-xs h-8 text-zinc-650 hover:text-zinc-800 border-zinc-200 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-800"
                    >
                      CSV
                    </Button>
                  </div>
                </div>

                <div className="space-y-3 divide-y divide-zinc-100 dark:divide-zinc-800">
                  <div className="pt-2">
                    <DRE_Row label="Faturamento de Serviços" value={resultadoOperacional.consolidado.receita_servicos} />
                  </div>
                  <div className="pt-2">
                    <DRE_Row label="Faturamento de Vendas de Produtos" value={resultadoOperacional.consolidado.receita_produtos} />
                  </div>
                  <div className="border-t border-zinc-200 dark:border-zinc-800 pt-3">
                    <DRE_Row label="Faturamento Bruto Total" value={resultadoOperacional.consolidado.receita_total} bold />
                  </div>
                  <div className="pt-2">
                    <DRE_Row label="(-) Custo de Mercadorias (CMV) & Insumos" value={-resultadoOperacional.consolidado.cmv} negative />
                  </div>
                  <div className="pt-2">
                    <DRE_Row label="(-) Comissões (Profissional + Auxiliar)" value={-resultadoOperacional.consolidado.comissoes} negative />
                  </div>
                  <div className="pt-2">
                    <DRE_Row label="(-) Taxas de Transação Financeiras" value={-resultadoOperacional.consolidado.taxas} negative />
                  </div>
                  <div className="border-t border-zinc-200 dark:border-zinc-800 pt-3">
                    <DRE_Row label="Resultado Operacional" value={resultadoOperacional.consolidado.resultado_operacional} bold highlight />
                  </div>
                  <div className="pt-2 flex justify-between items-center text-sm font-semibold">
                    <span className="text-zinc-500 dark:text-zinc-400">Margem Operacional (%)</span>
                    <span className="text-zinc-800 dark:text-zinc-200 font-mono">{(resultadoOperacional.consolidado.margem_operacional || 0).toFixed(2)}%</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </TabsContent>

        <TabsContent value="rentabilidade_servicos">
          {!resultadoOperacional?.servicos ? (
            <div className="text-zinc-400 p-8 text-center bg-white border border-zinc-200 rounded-xl">Carregando dados...</div>
          ) : (
            <div className="space-y-6 print-full-width rentabilidade-servicos-report">
              {/* Cards de Totalizadores */}
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 sm:gap-3">
                {/* Card Qtd */}
                <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 sm:p-4 shadow-sm flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-[9px] sm:text-[10px] font-bold text-zinc-400 dark:text-zinc-500 uppercase tracking-wider">Qtd Serviços</span>
                    <div className="p-1 rounded bg-sky-50 dark:bg-sky-950/30">
                      <ClipboardList className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-sky-500" />
                    </div>
                  </div>
                  <div className="font-display text-sm sm:text-base font-bold mt-1.5 text-zinc-800 dark:text-zinc-100 font-mono">
                    {(totalsServicos.quantidade || 0).toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 3 })}
                  </div>
                </div>

                {/* Card Faturamento */}
                <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 sm:p-4 shadow-sm flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-[9px] sm:text-[10px] font-bold text-zinc-400 dark:text-zinc-500 uppercase tracking-wider">Faturamento</span>
                    <div className="p-1 rounded bg-indigo-50 dark:bg-indigo-950/30">
                      <Scissors className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-indigo-500" />
                    </div>
                  </div>
                  <div className="font-display text-sm sm:text-base font-bold mt-1.5 text-zinc-800 dark:text-zinc-100 font-mono">
                    {fmtBRL(totalsServicos.faturamento)}
                  </div>
                </div>

                {/* Card Insumos */}
                <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 sm:p-4 shadow-sm flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-[9px] sm:text-[10px] font-bold text-zinc-400 dark:text-zinc-500 uppercase tracking-wider">Insumos</span>
                    <div className="p-1 rounded bg-rose-50 dark:bg-rose-950/30">
                      <TrendingDown className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-rose-500" />
                    </div>
                  </div>
                  <div className="font-display text-sm sm:text-base font-bold mt-1.5 text-rose-500 font-mono">
                    {fmtBRL(totalsServicos.insumos)}
                  </div>
                </div>

                {/* Card Comissão */}
                <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 sm:p-4 shadow-sm flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-[9px] sm:text-[10px] font-bold text-zinc-400 dark:text-zinc-500 uppercase tracking-wider">Comissão</span>
                    <div className="p-1 rounded bg-amber-50 dark:bg-amber-950/30">
                      <User className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-500" />
                    </div>
                  </div>
                  <div className="font-display text-sm sm:text-base font-bold mt-1.5 text-amber-600 dark:text-amber-500 font-mono">
                    {fmtBRL(totalsServicos.comissao)}
                  </div>
                </div>

                {/* Card Taxas */}
                <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 sm:p-4 shadow-sm flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-[9px] sm:text-[10px] font-bold text-zinc-400 dark:text-zinc-500 uppercase tracking-wider">Taxas</span>
                    <div className="p-1 rounded bg-orange-50 dark:bg-orange-950/30">
                      <CreditCard className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-orange-500" />
                    </div>
                  </div>
                  <div className="font-display text-sm sm:text-base font-bold mt-1.5 text-orange-600 dark:text-orange-500 font-mono">
                    {fmtBRL(totalsServicos.taxas)}
                  </div>
                </div>

                {/* Card Resultado */}
                <div className={`border rounded-xl p-3 sm:p-4 shadow-sm flex flex-col justify-between transition-all ${
                  totalsServicos.resultado >= 0 
                    ? "bg-emerald-50/20 dark:bg-emerald-950/10 border-emerald-200 dark:border-emerald-800/40" 
                    : "bg-rose-50/20 dark:bg-rose-950/10 border-rose-200 dark:border-rose-800/40"
                }`}>
                  <div className="flex items-center justify-between gap-1.5">
                    <span className={`text-[9px] sm:text-[10px] font-bold uppercase tracking-wider ${
                      totalsServicos.resultado >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
                    }`}>
                      Resultado
                    </span>
                    <div className={`p-1 rounded ${totalsServicos.resultado >= 0 ? "bg-emerald-50 dark:bg-emerald-950/30" : "bg-rose-50 dark:bg-rose-950/30"}`}>
                      {totalsServicos.resultado >= 0 ? (
                        <TrendingUp className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-500" />
                      ) : (
                        <TrendingDown className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-rose-500" />
                      )}
                    </div>
                  </div>
                  <div className={`font-display text-sm sm:text-base font-bold mt-1.5 font-mono ${
                    totalsServicos.resultado >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
                  }`}>
                    {fmtBRL(totalsServicos.resultado)}
                  </div>
                </div>

                {/* Card Margem (%) */}
                <div className={`border rounded-xl p-3 sm:p-4 shadow-sm flex flex-col justify-between transition-all col-span-2 sm:col-span-1 ${
                  totalMargemServicos >= 40 
                    ? "bg-emerald-50/20 dark:bg-emerald-950/10 border-emerald-200 dark:border-emerald-800/40" 
                    : totalMargemServicos >= 20 
                    ? "bg-amber-50/20 dark:bg-amber-950/10 border-amber-200 dark:border-amber-800/40" 
                    : "bg-rose-50/20 dark:bg-rose-950/10 border-rose-200 dark:border-rose-800/40"
                }`}>
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-[9px] sm:text-[10px] font-bold text-zinc-400 dark:text-zinc-500 uppercase tracking-wider">Margem (%)</span>
                    <div className="p-1 rounded bg-zinc-100 dark:bg-zinc-800">
                      <Percent className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-zinc-500" />
                    </div>
                  </div>
                  <div className={`font-display text-sm sm:text-base font-bold mt-1.5 font-mono ${
                    totalMargemServicos >= 40 ? "text-emerald-600 dark:text-emerald-400" : totalMargemServicos >= 20 ? "text-amber-600 dark:text-amber-400" : "text-rose-600 dark:text-rose-400"
                  }`}>
                    {(totalMargemServicos || 0).toFixed(1)}%
                  </div>
                </div>
              </div>

              {/* Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-zinc-100 dark:border-zinc-800 pb-3 no-print">
                <div className="relative flex-1 w-full sm:max-w-xs">
                  <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-zinc-400" />
                  <Input 
                    placeholder="Pesquisar serviço..." 
                    value={searchOperServico}
                    onChange={(e) => setSearchOperServico(e.target.value)}
                    className="pl-9 h-9 text-xs"
                  />
                </div>
                <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                  <Button onClick={() => window.print()} variant="outline" size="sm" className="text-xs h-8 flex-1 sm:flex-initial">
                    <Printer className="w-4 h-4 mr-1.5" /> PDF
                  </Button>
                  <Button 
                    onClick={() => handleExport(
                      'xlsx', 
                      'Rentabilidade_Servicos', 
                      ['Serviço', 'Qtd Serviços', 'Faturamento', 'Comissão', 'Taxas', 'Insumos', 'Resultado', 'Margem (%)'], 
                      ['servico_nome', 'quantidade', 'faturamento', 'comissao', 'taxas', 'insumos', 'resultado_operacional', 'margem'], 
                      sortedAndFilteredServicos
                    )} 
                    variant="outline" 
                    size="sm" 
                    className="text-xs h-8 flex-1 sm:flex-initial"
                  >
                    Excel
                  </Button>
                  <Button 
                    onClick={() => handleExport(
                      'csv', 
                      'Rentabilidade_Servicos', 
                      ['Serviço', 'Qtd Serviços', 'Faturamento', 'Comissão', 'Taxas', 'Insumos', 'Resultado', 'Margem (%)'], 
                      ['servico_nome', 'quantidade', 'faturamento', 'comissao', 'taxas', 'insumos', 'resultado_operacional', 'margem'], 
                      sortedAndFilteredServicos
                    )} 
                    variant="outline" 
                    size="sm" 
                    className="text-xs h-8 flex-1 sm:flex-initial"
                  >
                    CSV
                  </Button>
                </div>
              </div>

              {/* Mobile View: Cards */}
              <div className="md:hidden space-y-3">
                {sortedAndFilteredServicos.length === 0 ? (
                  <div className="text-center py-8 text-zinc-400 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs">
                    Nenhum serviço encontrado.
                  </div>
                ) : (
                  sortedAndFilteredServicos.map((s, idx) => (
                    <div 
                      key={idx} 
                      className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3.5 shadow-sm active:bg-zinc-50 dark:active:bg-zinc-800/60 transition-colors cursor-pointer space-y-2.5"
                      onClick={() => handleShowRentabilidadeDetail(s, 'servico')}
                    >
                      <div className="flex items-start justify-between gap-2 border-b border-zinc-100 dark:border-zinc-800/80 pb-2">
                        <div>
                          <div className="font-semibold text-sm text-zinc-800 dark:text-zinc-100">{s.servico_nome}</div>
                          <span className="text-[11px] text-zinc-400 font-mono">
                            {(s.quantidade || 0).toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 3 })} serviço(s)
                          </span>
                        </div>
                        <span className={`px-2 py-0.5 rounded text-[11px] font-bold border whitespace-nowrap font-mono ${
                          s.margem >= 50 
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-250 dark:bg-emerald-950/30 dark:text-emerald-400 dark:border-emerald-800/50' 
                            : s.margem >= 20 
                            ? 'bg-amber-50 text-amber-650 border-amber-200 dark:bg-amber-950/30 dark:text-amber-400 dark:border-amber-800/50' 
                            : 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/30 dark:text-rose-400 dark:border-rose-800/50'
                        }`}>
                          {(s.margem || 0).toFixed(1)}%
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div>
                          <span className="text-[10px] text-zinc-400 block uppercase font-medium">Faturamento</span>
                          <span className="font-mono font-semibold text-zinc-800 dark:text-zinc-200">{fmtBRL(s.faturamento)}</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-zinc-400 block uppercase font-medium">Insumos</span>
                          <span className="font-mono font-medium text-rose-550 dark:text-rose-400">{fmtBRL(s.insumos)}</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-zinc-400 block uppercase font-medium">Comissão</span>
                          <span className="font-mono font-medium text-amber-600 dark:text-amber-400">{fmtBRL(s.comissao)}</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-zinc-400 block uppercase font-medium">Taxas</span>
                          <span className="font-mono font-medium text-amber-700 dark:text-amber-500">{fmtBRL(s.taxas)}</span>
                        </div>
                      </div>

                      <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between">
                        <div>
                          <span className="text-[10px] text-zinc-400 uppercase font-bold mr-1.5">Resultado:</span>
                          <span className={`font-mono font-bold text-xs ${s.resultado_operacional >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                            {fmtBRL(s.resultado_operacional)}
                          </span>
                        </div>
                        <span className="text-[10px] font-medium text-[#84A59D] flex items-center gap-0.5">
                          Ver detalhamento &rarr;
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Desktop View: Table */}
              <div className="hidden md:block bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden shadow-sm">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left border-collapse min-w-[850px]">
                    <thead>
                      <tr className="bg-zinc-50 dark:bg-zinc-950 border-b border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400 font-bold uppercase tracking-wider">
                        <th className="px-4 py-3">
                          <SortHeader label="Serviço" field="servico_nome" currentField={sortServicoField} direction={sortServicoDirection} onSort={(f) => {
                            if (sortServicoField === f) setSortServicoDirection(d => d === 'asc' ? 'desc' : 'asc');
                            else { setSortServicoField(f); setSortServicoDirection('desc'); }
                          }} />
                        </th>
                        <th className="px-4 py-3 text-center">
                          <SortHeader label="Qtd Serviços" field="quantidade" currentField={sortServicoField} direction={sortServicoDirection} onSort={(f) => {
                            if (sortServicoField === f) setSortServicoDirection(d => d === 'asc' ? 'desc' : 'asc');
                            else { setSortServicoField(f); setSortServicoDirection('desc'); }
                          }} />
                        </th>
                        <th className="px-4 py-3 text-right">
                          <SortHeader label="Faturamento" field="faturamento" currentField={sortServicoField} direction={sortServicoDirection} onSort={(f) => {
                            if (sortServicoField === f) setSortServicoDirection(d => d === 'asc' ? 'desc' : 'asc');
                            else { setSortServicoField(f); setSortServicoDirection('desc'); }
                          }} />
                        </th>
                        <th className="px-4 py-3 text-right">
                          <SortHeader label="Insumos" field="insumos" currentField={sortServicoField} direction={sortServicoDirection} onSort={(f) => {
                            if (sortServicoField === f) setSortServicoDirection(d => d === 'asc' ? 'desc' : 'asc');
                            else { setSortServicoField(f); setSortServicoDirection('desc'); }
                          }} />
                        </th>
                        <th className="px-4 py-3 text-right">
                          <SortHeader label="Comissão" field="comissao" currentField={sortServicoField} direction={sortServicoDirection} onSort={(f) => {
                            if (sortServicoField === f) setSortServicoDirection(d => d === 'asc' ? 'desc' : 'asc');
                            else { setSortServicoField(f); setSortServicoDirection('desc'); }
                          }} />
                        </th>
                        <th className="px-4 py-3 text-right">
                          <SortHeader label="Taxas" field="taxas" currentField={sortServicoField} direction={sortServicoDirection} onSort={(f) => {
                            if (sortServicoField === f) setSortServicoDirection(d => d === 'asc' ? 'desc' : 'asc');
                            else { setSortServicoField(f); setSortServicoDirection('desc'); }
                          }} />
                        </th>
                        <th className="px-4 py-3 text-right">
                          <SortHeader label="Resultado" field="resultado_operacional" currentField={sortServicoField} direction={sortServicoDirection} onSort={(f) => {
                            if (sortServicoField === f) setSortServicoDirection(d => d === 'asc' ? 'desc' : 'asc');
                            else { setSortServicoField(f); setSortServicoDirection('desc'); }
                          }} />
                        </th>
                        <th className="px-4 py-3 text-center">
                          <SortHeader label="Margem" field="margem" currentField={sortServicoField} direction={sortServicoDirection} onSort={(f) => {
                            if (sortServicoField === f) setSortServicoDirection(d => d === 'asc' ? 'desc' : 'asc');
                            else { setSortServicoField(f); setSortServicoDirection('desc'); }
                          }} />
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                      {sortedAndFilteredServicos.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="text-center py-8 text-zinc-400">Nenhum serviço encontrado.</td>
                        </tr>
                      ) : sortedAndFilteredServicos.map((s, idx) => (
                        <tr key={idx} className="hover:bg-zinc-100 dark:hover:bg-zinc-800/50 cursor-pointer transition-colors" onClick={() => handleShowRentabilidadeDetail(s, 'servico')}>
                          <td className="px-4 py-3 font-semibold text-zinc-700 dark:text-zinc-300">{s.servico_nome}</td>
                          <td className="px-4 py-3 text-center font-mono">{(s.quantidade || 0).toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 3 })}</td>
                          <td className="px-4 py-3 text-right font-mono text-zinc-800 dark:text-zinc-200">{fmtBRL(s.faturamento)}</td>
                          <td className="px-4 py-3 text-right font-mono text-rose-550 dark:text-rose-400">{fmtBRL(s.insumos)}</td>
                          <td className="px-4 py-3 text-right font-mono text-amber-600 dark:text-amber-400">{fmtBRL(s.comissao)}</td>
                          <td className="px-4 py-3 text-right font-mono text-amber-700 dark:text-amber-500">{fmtBRL(s.taxas)}</td>
                          <td className={`px-4 py-3 text-right font-mono font-bold ${s.resultado_operacional >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>{fmtBRL(s.resultado_operacional)}</td>
                          <td className="px-4 py-3 text-center font-mono">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold border whitespace-nowrap ${
                              s.margem >= 50 
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-250 dark:bg-emerald-950/30 dark:text-emerald-400 dark:border-emerald-800/50' 
                                : s.margem >= 20 
                                ? 'bg-amber-50 text-amber-650 border-amber-200 dark:bg-amber-950/30 dark:text-amber-400 dark:border-amber-800/50' 
                                : 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/30 dark:text-rose-400 dark:border-rose-800/50'
                            }`}>
                              {(s.margem || 0).toFixed(1)}%
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

            </div>
          )}
        </TabsContent>

        <TabsContent value="rentabilidade_produtos">
          {!resultadoOperacional?.produtos ? (
            <div className="text-zinc-400 p-8 text-center bg-white border border-zinc-200 rounded-xl">Carregando dados...</div>
          ) : (
            <div className="space-y-6 print-full-width">
              {/* Totalizadores */}
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 sm:gap-3">
                <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 sm:p-4 shadow-sm flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-[9px] sm:text-[10px] font-bold text-zinc-400 dark:text-zinc-500 uppercase tracking-wider">Qtd</span>
                    <div className="p-1 rounded bg-sky-50 dark:bg-sky-950/30"><ClipboardList className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-sky-500" /></div>
                  </div>
                  <div className="font-display text-sm sm:text-base font-bold mt-1.5 text-zinc-800 dark:text-zinc-100 font-mono">
                    {(totalsProdutos.quantidade || 0).toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 3 })}
                  </div>
                </div>
                <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 sm:p-4 shadow-sm flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-[9px] sm:text-[10px] font-bold text-zinc-400 dark:text-zinc-500 uppercase tracking-wider">Faturamento</span>
                    <div className="p-1 rounded bg-indigo-50 dark:bg-indigo-950/30"><Package className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-indigo-500" /></div>
                  </div>
                  <div className="font-display text-sm sm:text-base font-bold mt-1.5 text-zinc-800 dark:text-zinc-100 font-mono">{fmtBRL(totalsProdutos.faturamento)}</div>
                </div>
                <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 sm:p-4 shadow-sm flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-[9px] sm:text-[10px] font-bold text-zinc-400 dark:text-zinc-500 uppercase tracking-wider">CMV</span>
                    <div className="p-1 rounded bg-rose-50 dark:bg-rose-950/30"><TrendingDown className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-rose-500" /></div>
                  </div>
                  <div className="font-display text-sm sm:text-base font-bold mt-1.5 text-rose-500 font-mono">{fmtBRL(totalsProdutos.cmv)}</div>
                </div>
                <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 sm:p-4 shadow-sm flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-[9px] sm:text-[10px] font-bold text-zinc-400 dark:text-zinc-500 uppercase tracking-wider">Comissão</span>
                    <div className="p-1 rounded bg-amber-50 dark:bg-amber-950/30"><User className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-500" /></div>
                  </div>
                  <div className="font-display text-sm sm:text-base font-bold mt-1.5 text-amber-600 dark:text-amber-500 font-mono">{fmtBRL(totalsProdutos.comissao)}</div>
                </div>
                <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 sm:p-4 shadow-sm flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-[9px] sm:text-[10px] font-bold text-zinc-400 dark:text-zinc-500 uppercase tracking-wider">Taxas</span>
                    <div className="p-1 rounded bg-orange-50 dark:bg-orange-950/30"><CreditCard className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-orange-500" /></div>
                  </div>
                  <div className="font-display text-sm sm:text-base font-bold mt-1.5 text-orange-600 dark:text-orange-500 font-mono">{fmtBRL(totalsProdutos.taxas)}</div>
                </div>
                <div className={`border rounded-xl p-3 sm:p-4 shadow-sm flex flex-col justify-between ${totalsProdutos.resultado >= 0 ? "bg-emerald-50/20 dark:bg-emerald-950/10 border-emerald-200 dark:border-emerald-800/40" : "bg-rose-50/20 dark:bg-rose-950/10 border-rose-200 dark:border-rose-800/40"}`}>
                  <div className="flex items-center justify-between gap-1.5">
                    <span className={`text-[9px] sm:text-[10px] font-bold uppercase tracking-wider ${totalsProdutos.resultado >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}`}>Resultado</span>
                    <div className={`p-1 rounded ${totalsProdutos.resultado >= 0 ? "bg-emerald-50 dark:bg-emerald-950/30" : "bg-rose-50 dark:bg-rose-950/30"}`}>
                      {totalsProdutos.resultado >= 0 ? <TrendingUp className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-500" /> : <TrendingDown className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-rose-500" />}
                    </div>
                  </div>
                  <div className={`font-display text-sm sm:text-base font-bold mt-1.5 font-mono ${totalsProdutos.resultado >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}`}>{fmtBRL(totalsProdutos.resultado)}</div>
                </div>
                <div className={`border rounded-xl p-3 sm:p-4 shadow-sm flex flex-col justify-between col-span-2 sm:col-span-1 ${totalMargemProdutos >= 40 ? "bg-emerald-50/20 dark:bg-emerald-950/10 border-emerald-200 dark:border-emerald-800/40" : totalMargemProdutos >= 15 ? "bg-amber-50/20 dark:bg-amber-950/10 border-amber-200 dark:border-amber-800/40" : "bg-rose-50/20 dark:bg-rose-950/10 border-rose-200 dark:border-rose-800/40"}`}>
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-[9px] sm:text-[10px] font-bold text-zinc-400 dark:text-zinc-500 uppercase tracking-wider">Margem (%)</span>
                    <div className="p-1 rounded bg-zinc-100 dark:bg-zinc-800"><Percent className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-zinc-500" /></div>
                  </div>
                  <div className={`font-display text-sm sm:text-base font-bold mt-1.5 font-mono ${totalMargemProdutos >= 40 ? "text-emerald-600 dark:text-emerald-400" : totalMargemProdutos >= 15 ? "text-amber-600 dark:text-amber-400" : "text-rose-600 dark:text-rose-400"}`}>{(totalMargemProdutos || 0).toFixed(1)}%</div>
                </div>
              </div>

              {/* Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-100 pb-3 no-print">
                <div className="relative flex-1 max-w-xs">
                  <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-zinc-400" />
                  <Input 
                    placeholder="Pesquisar produto..." 
                    value={searchOperProduto}
                    onChange={(e) => {
                      setSearchOperProduto(e.target.value);
                      setRentabilidadeProdutosPage(1);
                    }}
                    className="pl-9 h-9 text-xs"
                  />
                </div>
                <div className="flex gap-2">
                  <Button onClick={() => window.print()} variant="outline" size="sm" className="text-xs h-8">
                    <Printer className="w-4 h-4 mr-1.5" /> PDF
                  </Button>
                  <Button 
                    onClick={() => handleExport(
                      'xlsx', 
                      'Rentabilidade_Produtos', 
                      ['Produto', 'Quantidade', 'Faturamento', 'CMV', 'Comissão', 'Taxas', 'Resultado', 'Margem (%)'], 
                      ['produto_nome', 'quantidade', 'faturamento', 'cmv', 'comissao', 'taxas', 'resultado_operacional', 'margem'], 
                      sortedAndFilteredProdutos
                    )} 
                    variant="outline" 
                    size="sm" 
                    className="text-xs h-8"
                  >
                    Excel
                  </Button>
                  <Button 
                    onClick={() => handleExport(
                      'csv', 
                      'Rentabilidade_Produtos', 
                      ['Produto', 'Quantidade', 'Faturamento', 'CMV', 'Comissão', 'Taxas', 'Resultado', 'Margem (%)'], 
                      ['produto_nome', 'quantidade', 'faturamento', 'cmv', 'comissao', 'taxas', 'resultado_operacional', 'margem'], 
                      sortedAndFilteredProdutos
                    )} 
                    variant="outline" 
                    size="sm" 
                    className="text-xs h-8"
                  >
                    CSV
                  </Button>
                </div>
              </div>

              {/* Mobile View: Cards */}
              <div className="md:hidden space-y-3">
                {sortedAndFilteredProdutos.length === 0 ? (
                  <div className="text-center py-8 text-zinc-400 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs">
                    Nenhum produto encontrado.
                  </div>
                ) : (
                  paginatedRentabilidadeProdutos.map((p, idx) => (
                    <div 
                      key={idx} 
                      className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3.5 shadow-sm active:bg-zinc-50 dark:active:bg-zinc-800/60 transition-colors cursor-pointer space-y-2.5"
                      onClick={() => handleShowRentabilidadeDetail(p, 'produto')}
                    >
                      <div className="flex items-start justify-between gap-2 border-b border-zinc-100 dark:border-zinc-800/80 pb-2">
                        <div>
                          <div className="font-semibold text-sm text-zinc-800 dark:text-zinc-100">{p.produto_nome}</div>
                          <span className="text-[11px] text-zinc-400 font-mono">
                            {(p.quantidade || 0).toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 3 })} un
                          </span>
                        </div>
                        <span className={`px-2 py-0.5 rounded text-[11px] font-bold border whitespace-nowrap font-mono ${
                          p.margem >= 40 
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-250 dark:bg-emerald-950/30 dark:text-emerald-400 dark:border-emerald-800/50' 
                            : p.margem >= 15 
                            ? 'bg-amber-50 text-amber-650 border-amber-200 dark:bg-amber-950/30 dark:text-amber-400 dark:border-amber-800/50' 
                            : 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/30 dark:text-rose-400 dark:border-rose-800/50'
                        }`}>
                          {(p.margem || 0).toFixed(1)}%
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div>
                          <span className="text-[10px] text-zinc-400 block uppercase font-medium">Faturamento</span>
                          <span className="font-mono font-semibold text-zinc-800 dark:text-zinc-200">{fmtBRL(p.faturamento)}</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-zinc-400 block uppercase font-medium">CMV</span>
                          <span className="font-mono font-medium text-rose-550 dark:text-rose-400">{fmtBRL(p.cmv)}</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-zinc-400 block uppercase font-medium">Comissão</span>
                          <span className="font-mono font-medium text-amber-600 dark:text-amber-400">{fmtBRL(p.comissao)}</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-zinc-400 block uppercase font-medium">Taxas</span>
                          <span className="font-mono font-medium text-amber-700 dark:text-amber-500">{fmtBRL(p.taxas)}</span>
                        </div>
                      </div>

                      <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between">
                        <div>
                          <span className="text-[10px] text-zinc-400 uppercase font-bold mr-1.5">Resultado:</span>
                          <span className={`font-mono font-bold text-xs ${p.resultado_operacional >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                            {fmtBRL(p.resultado_operacional)}
                          </span>
                        </div>
                        <span className="text-[10px] font-medium text-[#84A59D] flex items-center gap-0.5">
                          Ver detalhamento &rarr;
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Desktop View: Table */}
              <div className="hidden md:block bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden shadow-sm">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left border-collapse min-w-[850px]">
                    <thead>
                      <tr className="bg-zinc-50 dark:bg-zinc-950 border-b border-zinc-200 dark:border-zinc-850 text-zinc-500 dark:text-zinc-400 font-bold uppercase tracking-wider">
                        <th className="px-4 py-3">
                          <SortHeader label="Produto" field="produto_nome" currentField={sortProdutoField} direction={sortProdutoDirection} onSort={(f) => {
                            if (sortProdutoField === f) setSortProdutoDirection(d => d === 'asc' ? 'desc' : 'asc');
                            else { setSortProdutoField(f); setSortProdutoDirection('desc'); }
                          }} />
                        </th>
                        <th className="px-4 py-3 text-center">
                          <SortHeader label="Qtd" field="quantidade" currentField={sortProdutoField} direction={sortProdutoDirection} onSort={(f) => {
                            if (sortProdutoField === f) setSortProdutoDirection(d => d === 'asc' ? 'desc' : 'asc');
                            else { setSortProdutoField(f); setSortProdutoDirection('desc'); }
                          }} />
                        </th>
                        <th className="px-4 py-3 text-right">
                          <SortHeader label="Faturamento" field="faturamento" currentField={sortProdutoField} direction={sortProdutoDirection} onSort={(f) => {
                            if (sortProdutoField === f) setSortProdutoDirection(d => d === 'asc' ? 'desc' : 'asc');
                            else { setSortProdutoField(f); setSortProdutoDirection('desc'); }
                          }} />
                        </th>
                        <th className="px-4 py-3 text-right">
                          <SortHeader label="CMV" field="cmv" currentField={sortProdutoField} direction={sortProdutoDirection} onSort={(f) => {
                            if (sortProdutoField === f) setSortProdutoDirection(d => d === 'asc' ? 'desc' : 'asc');
                            else { setSortProdutoField(f); setSortProdutoDirection('desc'); }
                          }} />
                        </th>
                        <th className="px-4 py-3 text-right">
                          <SortHeader label="Comissão" field="comissao" currentField={sortProdutoField} direction={sortProdutoDirection} onSort={(f) => {
                            if (sortProdutoField === f) setSortProdutoDirection(d => d === 'asc' ? 'desc' : 'asc');
                            else { setSortProdutoField(f); setSortProdutoDirection('desc'); }
                          }} />
                        </th>
                        <th className="px-4 py-3 text-right">
                          <SortHeader label="Taxas" field="taxas" currentField={sortProdutoField} direction={sortProdutoDirection} onSort={(f) => {
                            if (sortProdutoField === f) setSortProdutoDirection(d => d === 'asc' ? 'desc' : 'asc');
                            else { setSortProdutoField(f); setSortProdutoDirection('desc'); }
                          }} />
                        </th>
                        <th className="px-4 py-3 text-right">
                          <SortHeader label="Resultado" field="resultado_operacional" currentField={sortProdutoField} direction={sortProdutoDirection} onSort={(f) => {
                            if (sortProdutoField === f) setSortProdutoDirection(d => d === 'asc' ? 'desc' : 'asc');
                            else { setSortProdutoField(f); setSortProdutoDirection('desc'); }
                          }} />
                        </th>
                        <th className="px-4 py-3 text-center">
                          <SortHeader label="Margem" field="margem" currentField={sortProdutoField} direction={sortProdutoDirection} onSort={(f) => {
                            if (sortProdutoField === f) setSortProdutoDirection(d => d === 'asc' ? 'desc' : 'asc');
                            else { setSortProdutoField(f); setSortProdutoDirection('desc'); }
                          }} />
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                      {sortedAndFilteredProdutos.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="text-center py-8 text-zinc-400">Nenhum produto encontrado.</td>
                        </tr>
                      ) : paginatedRentabilidadeProdutos.map((p, idx) => (
                        <tr key={idx} className="hover:bg-zinc-100 dark:hover:bg-zinc-800/50 cursor-pointer transition-colors" onClick={() => handleShowRentabilidadeDetail(p, 'produto')}>
                          <td className="px-4 py-3 font-semibold text-zinc-700 dark:text-zinc-300">{p.produto_nome}</td>
                          <td className="px-4 py-3 text-center font-mono">{(p.quantidade || 0).toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 3 })}</td>
                          <td className="px-4 py-3 text-right font-mono text-zinc-800 dark:text-zinc-200">{fmtBRL(p.faturamento)}</td>
                          <td className="px-4 py-3 text-right font-mono text-rose-550 dark:text-rose-400">{fmtBRL(p.cmv)}</td>
                          <td className="px-4 py-3 text-right font-mono text-amber-600 dark:text-amber-400">{fmtBRL(p.comissao)}</td>
                          <td className="px-4 py-3 text-right font-mono text-amber-700 dark:text-amber-500">{fmtBRL(p.taxas)}</td>
                          <td className={`px-4 py-3 text-right font-mono font-bold ${p.resultado_operacional >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>{fmtBRL(p.resultado_operacional)}</td>
                          <td className="px-4 py-3 text-center font-mono">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold border whitespace-nowrap ${
                              p.margem >= 40 
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-250 dark:bg-emerald-950/30 dark:text-emerald-400 dark:border-emerald-800/50' 
                                : p.margem >= 15 
                                ? 'bg-amber-50 text-amber-650 border-amber-200 dark:bg-amber-950/30 dark:text-amber-400 dark:border-amber-800/50' 
                                : 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/30 dark:text-rose-400 dark:border-rose-800/50'
                            }`}>
                              {(p.margem || 0).toFixed(1)}%
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
              {rentabilidadeProdutosTotalPages > 1 && (
                <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 shadow-sm select-none no-print">
                  <span className="text-xs text-zinc-500 dark:text-zinc-400 font-medium">
                    Exibindo <span className="font-semibold text-zinc-800 dark:text-zinc-200">{Math.min(sortedAndFilteredProdutos.length, (rentabilidadeProdutosActivePage - 1) * REPORT_PAGE_SIZE + 1)}</span> a{" "}
                    <span className="font-semibold text-zinc-800 dark:text-zinc-200">{Math.min(sortedAndFilteredProdutos.length, rentabilidadeProdutosActivePage * REPORT_PAGE_SIZE)}</span> de{" "}
                    <span className="font-semibold text-zinc-800 dark:text-zinc-200">{sortedAndFilteredProdutos.length}</span> registros
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setRentabilidadeProdutosPage(prev => Math.max(1, prev - 1))}
                      disabled={rentabilidadeProdutosActivePage === 1}
                      className="h-8 px-2.5 text-xs font-semibold gap-1 dark:border-zinc-800"
                    >
                      <ChevronLeft className="w-4 h-4" /> Anterior
                    </Button>
                    <span className="px-3 text-xs font-semibold text-zinc-600 dark:text-zinc-300">
                      Página {rentabilidadeProdutosActivePage} de {rentabilidadeProdutosTotalPages}
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setRentabilidadeProdutosPage(prev => Math.min(rentabilidadeProdutosTotalPages, prev + 1))}
                      disabled={rentabilidadeProdutosActivePage === rentabilidadeProdutosTotalPages}
                      className="h-8 px-2.5 text-xs font-semibold gap-1 dark:border-zinc-800"
                    >
                      Próxima <ChevronRight className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </TabsContent>

        <TabsContent value="analitico_vendas">
          {!resultadoOperacional?.vendas ? (
            <div className="text-zinc-400 p-8 text-center bg-white border border-zinc-200 rounded-xl">Carregando dados...</div>
          ) : (
            <div className="space-y-6 print-full-width analitico-vendas-report">
              {/* Cards de Totalizadores */}
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
                {/* Card Produtos */}
                <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 shadow-sm flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold text-zinc-400 dark:text-zinc-500 uppercase tracking-wider">Produtos</span>
                    <div className="p-1 rounded bg-sky-50 dark:bg-sky-950/30">
                      <Package className="w-4 h-4 text-sky-500" />
                    </div>
                  </div>
                  <div className="font-display text-base font-bold mt-2 text-zinc-800 dark:text-zinc-100 font-mono">
                    {fmtBRL(totalsVendas.produtos)}
                  </div>
                </div>

                {/* Card Serviços */}
                <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 shadow-sm flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold text-zinc-400 dark:text-zinc-500 uppercase tracking-wider">Serviços</span>
                    <div className="p-1 rounded bg-indigo-50 dark:bg-indigo-950/30">
                      <Scissors className="w-4 h-4 text-indigo-500" />
                    </div>
                  </div>
                  <div className="font-display text-base font-bold mt-2 text-zinc-800 dark:text-zinc-100 font-mono">
                    {fmtBRL(totalsVendas.servicos)}
                  </div>
                </div>

                {/* Card CMV */}
                <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 shadow-sm flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold text-zinc-400 dark:text-zinc-500 uppercase tracking-wider">CMV</span>
                    <div className="p-1 rounded bg-rose-50 dark:bg-rose-950/30">
                      <TrendingDown className="w-4 h-4 text-rose-500" />
                    </div>
                  </div>
                  <div className="font-display text-base font-bold mt-2 text-rose-500 font-mono">
                    {fmtBRL(totalsVendas.cmv)}
                  </div>
                </div>

                {/* Card Comissão */}
                <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 shadow-sm flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold text-zinc-400 dark:text-zinc-500 uppercase tracking-wider">Comissão</span>
                    <div className="p-1 rounded bg-amber-50 dark:bg-amber-950/30">
                      <User className="w-4 h-4 text-amber-500" />
                    </div>
                  </div>
                  <div className="font-display text-base font-bold mt-2 text-amber-600 dark:text-amber-500 font-mono">
                    {fmtBRL(totalsVendas.comissao)}
                  </div>
                </div>

                {/* Card Taxas */}
                <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 shadow-sm flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold text-zinc-400 dark:text-zinc-500 uppercase tracking-wider">Taxas</span>
                    <div className="p-1 rounded bg-orange-50 dark:bg-orange-950/30">
                      <CreditCard className="w-4 h-4 text-orange-500" />
                    </div>
                  </div>
                  <div className="font-display text-base font-bold mt-2 text-orange-600 dark:text-orange-500 font-mono">
                    {fmtBRL(totalsVendas.taxas)}
                  </div>
                </div>

                {/* Card Resultado */}
                <div className={`border rounded-xl p-4 shadow-sm flex flex-col justify-between transition-all ${
                  totalsVendas.resultado >= 0 
                    ? "bg-emerald-50/20 dark:bg-emerald-950/10 border-emerald-200 dark:border-emerald-800/40" 
                    : "bg-rose-50/20 dark:bg-rose-950/10 border-rose-200 dark:border-rose-800/40"
                }`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-[10px] font-bold uppercase tracking-wider ${
                      totalsVendas.resultado >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
                    }`}>
                      Resultado
                    </span>
                    <div className={`p-1 rounded ${
                      totalsVendas.resultado >= 0 ? "bg-emerald-50 dark:bg-emerald-950/30" : "bg-rose-50 dark:bg-rose-950/30"
                    }`}>
                      {totalsVendas.resultado >= 0 ? (
                        <TrendingUp className="w-4 h-4 text-emerald-500" />
                      ) : (
                        <TrendingDown className="w-4 h-4 text-rose-500" />
                      )}
                    </div>
                  </div>
                  <div className={`font-display text-base font-bold mt-2 font-mono ${
                    totalsVendas.resultado >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
                  }`}>
                    {fmtBRL(totalsVendas.resultado)}
                  </div>
                </div>

                {/* Card Margem */}
                <div className={`border rounded-xl p-4 shadow-sm flex flex-col justify-between transition-all ${
                  totalMargemVendas >= 35 
                    ? "bg-emerald-50/20 dark:bg-emerald-950/10 border-emerald-200 dark:border-emerald-800/40" 
                    : totalMargemVendas >= 15 
                    ? "bg-amber-50/20 dark:bg-amber-950/10 border-amber-200 dark:border-amber-800/40" 
                    : "bg-rose-50/20 dark:bg-rose-950/10 border-rose-200 dark:border-rose-800/40"
                }`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-[10px] font-bold uppercase tracking-wider ${
                      totalMargemVendas >= 35 
                        ? "text-emerald-600 dark:text-emerald-400" 
                        : totalMargemVendas >= 15 
                        ? "text-amber-600 dark:text-amber-400" 
                        : "text-rose-600 dark:text-rose-400"
                    }`}>
                      Margem
                    </span>
                    <div className={`p-1 rounded ${
                      totalMargemVendas >= 35 
                        ? "bg-emerald-50 dark:bg-emerald-950/30" 
                        : totalMargemVendas >= 15 
                        ? "bg-amber-50 dark:bg-amber-950/30" 
                        : "bg-rose-50 dark:bg-rose-950/30"
                    }`}>
                      <Percent className={`w-4 h-4 ${
                        totalMargemVendas >= 35 
                          ? "text-emerald-500" 
                          : totalMargemVendas >= 15 
                          ? "text-amber-500" 
                          : "text-rose-500"
                      }`} />
                    </div>
                  </div>
                  <div className={`font-display text-base font-bold mt-2 font-mono ${
                    totalMargemVendas >= 35 
                      ? "text-emerald-600 dark:text-emerald-400" 
                      : totalMargemVendas >= 15 
                      ? "text-amber-600 dark:text-amber-400" 
                      : "text-rose-600 dark:text-rose-400"
                  }`}>
                    {totalMargemVendas.toFixed(1)}%
                  </div>
                </div>
              </div>
              {/* Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-100 pb-3 no-print">
                <div className="relative flex-1 max-w-xs">
                  <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-zinc-400" />
                  <Input 
                    placeholder="Pesquisar venda (Nº, profissional, cliente)..." 
                    value={searchOperVenda}
                    onChange={(e) => setSearchOperVenda(e.target.value)}
                    className="pl-9 h-9 text-xs"
                  />
                </div>
                <div className="flex gap-2">
                  <Button onClick={() => window.print()} variant="outline" size="sm" className="text-xs h-8">
                    <Printer className="w-4 h-4 mr-1.5" /> PDF
                  </Button>
                  <Button 
                    onClick={() => handleExport(
                      'xlsx', 
                      'Analitico_Venda', 
                      ['Venda', 'Data', 'Cliente', 'Profissional', 'Valor Prod.', 'Valor Serv.', 'Faturamento Total', 'CMV', 'Comissão', 'Taxas', 'Resultado', 'Margem (%)'], 
                      ['numero', 'data', 'cliente', 'profissional', 'valor_produtos', 'valor_servicos', 'faturamento_total', 'cmv', 'comissao', 'taxas', 'resultado_operacional', 'margem'], 
                      sortedAndFilteredVendas.map(v => ({ ...v, data: formatAgendaDate(v.data) }))
                    )} 
                    variant="outline" 
                    size="sm" 
                    className="text-xs h-8"
                  >
                    Excel
                  </Button>
                  <Button 
                    onClick={() => handleExport(
                      'csv', 
                      'Analitico_Venda', 
                      ['Venda', 'Data', 'Cliente', 'Profissional', 'Valor Prod.', 'Valor Serv.', 'Faturamento Total', 'CMV', 'Comissão', 'Taxas', 'Resultado', 'Margem (%)'], 
                      ['numero', 'data', 'cliente', 'profissional', 'valor_produtos', 'valor_servicos', 'faturamento_total', 'cmv', 'comissao', 'taxas', 'resultado_operacional', 'margem'], 
                      sortedAndFilteredVendas.map(v => ({ ...v, data: formatAgendaDate(v.data) }))
                    )} 
                    variant="outline" 
                    size="sm" 
                    className="text-xs h-8"
                  >
                    CSV
                  </Button>
                </div>
              </div>

              {/* Mobile View: Cards */}
              <div className="md:hidden space-y-3">
                {sortedAndFilteredVendas.length === 0 ? (
                  <div className="text-center py-8 text-zinc-400 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl text-xs">
                    Nenhuma venda encontrada.
                  </div>
                ) : (
                  sortedAndFilteredVendas.map((v, idx) => (
                    <div 
                      key={idx} 
                      className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3.5 shadow-sm space-y-2.5"
                    >
                      <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800 pb-2">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-sm text-zinc-800 dark:text-zinc-100">{v.numero}</span>
                          <span className="text-[11px] text-zinc-400 font-mono">
                            {formatAgendaDate(v.data)}
                          </span>
                        </div>
                        <span className={`px-2 py-0.5 rounded text-[11px] font-bold border whitespace-nowrap font-mono ${
                          v.margem >= 35 
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-400 dark:border-emerald-800/50' 
                            : v.margem >= 15 
                            ? 'bg-amber-50 text-amber-650 border-amber-200 dark:bg-amber-950/30 dark:text-amber-400 dark:border-amber-800/50' 
                            : 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/30 dark:text-rose-400 dark:border-rose-800/50'
                        }`}>
                          {(v.margem || 0).toFixed(1)}%
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div>
                          <span className="text-[10px] text-zinc-400 block uppercase font-medium">Cliente</span>
                          <span className="font-semibold text-zinc-800 dark:text-zinc-200 truncate block">{v.cliente}</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-zinc-400 block uppercase font-medium">Profissional</span>
                          <span className="text-zinc-600 dark:text-zinc-400 truncate block">{v.profissional}</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-zinc-400 block uppercase font-medium">Prod / Serv</span>
                          <span className="font-mono text-zinc-700 dark:text-zinc-300">{fmtBRL(v.valor_produtos)} / {fmtBRL(v.valor_servicos)}</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-zinc-400 block uppercase font-medium">Faturamento Total</span>
                          <span className="font-mono font-bold text-zinc-900 dark:text-zinc-100">{fmtBRL(v.faturamento_total)}</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-zinc-400 block uppercase font-medium">CMV & Insumos</span>
                          <span className="font-mono text-rose-500 font-medium">{fmtBRL(v.cmv)}</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-zinc-400 block uppercase font-medium">Comissão & Taxas</span>
                          <span className="font-mono text-amber-600 font-medium">{fmtBRL(v.comissao)} / {fmtBRL(v.taxas)}</span>
                        </div>
                      </div>

                      <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between">
                        <span className="text-[10px] text-zinc-400 uppercase font-bold">Resultado Operacional:</span>
                        <span className={`font-mono font-bold text-xs ${v.resultado_operacional >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                          {fmtBRL(v.resultado_operacional)}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Desktop View: Table */}
              <div className="hidden md:block bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden shadow-sm analitico-vendas-screen-table">
                <div className="overflow-x-auto">
                  <table className="w-full text-[11px] text-left border-collapse min-w-[1000px]">
                    <thead>
                      <tr className="bg-zinc-50 dark:bg-zinc-950 border-b border-zinc-200 dark:border-zinc-800 text-zinc-500 font-bold uppercase tracking-wider">
                        <th className="px-3 py-3">
                          <SortHeader label="Venda" field="numero" currentField={sortVendaField} direction={sortVendaDirection} onSort={(f) => {
                            if (sortVendaField === f) setSortVendaDirection(d => d === 'asc' ? 'desc' : 'asc');
                            else { setSortVendaField(f); setSortVendaDirection('desc'); }
                          }} />
                        </th>
                        <th className="px-3 py-3">
                          <SortHeader label="Data" field="data" currentField={sortVendaField} direction={sortVendaDirection} onSort={(f) => {
                            if (sortVendaField === f) setSortVendaDirection(d => d === 'asc' ? 'desc' : 'asc');
                            else { setSortVendaField(f); setSortVendaDirection('desc'); }
                          }} />
                        </th>
                        <th className="px-3 py-3">
                          <SortHeader label="Cliente" field="cliente" currentField={sortVendaField} direction={sortVendaDirection} onSort={(f) => {
                            if (sortVendaField === f) setSortVendaDirection(d => d === 'asc' ? 'desc' : 'asc');
                            else { setSortVendaField(f); setSortVendaDirection('desc'); }
                          }} />
                        </th>
                        <th className="px-3 py-3">
                          <SortHeader label="Profissional" field="profissional" currentField={sortVendaField} direction={sortVendaDirection} onSort={(f) => {
                            if (sortVendaField === f) setSortVendaDirection(d => d === 'asc' ? 'desc' : 'asc');
                            else { setSortVendaField(f); setSortVendaDirection('desc'); }
                          }} />
                        </th>
                        <th className="px-3 py-3 text-right">
                          <SortHeader label="Produtos" field="valor_produtos" currentField={sortVendaField} direction={sortVendaDirection} onSort={(f) => {
                            if (sortVendaField === f) setSortVendaDirection(d => d === 'asc' ? 'desc' : 'asc');
                            else { setSortVendaField(f); setSortVendaDirection('desc'); }
                          }} />
                        </th>
                        <th className="px-3 py-3 text-right">
                          <SortHeader label="Serviços" field="valor_servicos" currentField={sortVendaField} direction={sortVendaDirection} onSort={(f) => {
                            if (sortVendaField === f) setSortVendaDirection(d => d === 'asc' ? 'desc' : 'asc');
                            else { setSortVendaField(f); setSortVendaDirection('desc'); }
                          }} />
                        </th>
                        <th className="px-3 py-3 text-right">
                          <SortHeader label="Faturamento total" field="faturamento_total" currentField={sortVendaField} direction={sortVendaDirection} onSort={(f) => {
                            if (sortVendaField === f) setSortVendaDirection(d => d === 'asc' ? 'desc' : 'asc');
                            else { setSortVendaField(f); setSortVendaDirection('desc'); }
                          }} />
                        </th>
                        <th className="px-3 py-3 text-right">
                          <SortHeader label="CMV" field="cmv" currentField={sortVendaField} direction={sortVendaDirection} onSort={(f) => {
                            if (sortVendaField === f) setSortVendaDirection(d => d === 'asc' ? 'desc' : 'asc');
                            else { setSortVendaField(f); setSortVendaDirection('desc'); }
                          }} />
                        </th>
                        <th className="px-3 py-3 text-right">
                          <SortHeader label="Comissão" field="comissao" currentField={sortVendaField} direction={sortVendaDirection} onSort={(f) => {
                            if (sortVendaField === f) setSortVendaDirection(d => d === 'asc' ? 'desc' : 'asc');
                            else { setSortVendaField(f); setSortVendaDirection('desc'); }
                          }} />
                        </th>
                        <th className="px-3 py-3 text-right">
                          <SortHeader label="Taxas" field="taxas" currentField={sortVendaField} direction={sortVendaDirection} onSort={(f) => {
                            if (sortVendaField === f) setSortVendaDirection(d => d === 'asc' ? 'desc' : 'asc');
                            else { setSortVendaField(f); setSortVendaDirection('desc'); }
                          }} />
                        </th>
                        <th className="px-3 py-3 text-right">
                          <SortHeader label="Resultado operacional" field="resultado_operacional" currentField={sortVendaField} direction={sortVendaDirection} onSort={(f) => {
                            if (sortVendaField === f) setSortVendaDirection(d => d === 'asc' ? 'desc' : 'asc');
                            else { setSortVendaField(f); setSortVendaDirection('desc'); }
                          }} />
                        </th>
                        <th className="px-3 py-3 text-center">
                          <SortHeader label="Margem" field="margem" currentField={sortVendaField} direction={sortVendaDirection} onSort={(f) => {
                            if (sortVendaField === f) setSortVendaDirection(d => d === 'asc' ? 'desc' : 'asc');
                            else { setSortVendaField(f); setSortVendaDirection('desc'); }
                          }} />
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                      {sortedAndFilteredVendas.length === 0 ? (
                        <tr>
                          <td colSpan={12} className="text-center py-8 text-zinc-400">Nenhuma venda encontrada.</td>
                        </tr>
                      ) : sortedAndFilteredVendas.map((v, idx) => (
                        <tr key={idx} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/50 transition-colors">
                          <td className="px-3 py-2.5 font-semibold text-zinc-700 dark:text-zinc-300">{v.numero}</td>
                          <td className="px-3 py-2.5 text-zinc-500 dark:text-zinc-400 font-mono">{formatAgendaDate(v.data)}</td>
                          <td className="px-3 py-2.5 font-medium text-zinc-800 dark:text-zinc-200 truncate max-w-[120px]" title={v.cliente}>{v.cliente}</td>
                          <td className="px-3 py-2.5 text-zinc-600 dark:text-zinc-400 truncate max-w-[100px]" title={v.profissional}>{v.profissional}</td>
                          <td className="px-3 py-2.5 text-right font-mono text-zinc-700 dark:text-zinc-300">{fmtBRL(v.valor_produtos)}</td>
                          <td className="px-3 py-2.5 text-right font-mono text-zinc-700 dark:text-zinc-300">{fmtBRL(v.valor_servicos)}</td>
                          <td className="px-3 py-2.5 text-right font-mono text-zinc-800 dark:text-zinc-100 font-semibold">{fmtBRL(v.faturamento_total)}</td>
                          <td className="px-3 py-2.5 text-right font-mono text-rose-500">{fmtBRL(v.cmv)}</td>
                          <td className="px-3 py-2.5 text-right font-mono text-amber-600">{fmtBRL(v.comissao)}</td>
                          <td className="px-3 py-2.5 text-right font-mono text-amber-700">{fmtBRL(v.taxas)}</td>
                          <td className={`px-3 py-2.5 text-right font-mono font-bold ${v.resultado_operacional >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>{fmtBRL(v.resultado_operacional)}</td>
                          <td className="px-3 py-2.5 text-center font-mono">
                            <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                              v.margem >= 35 
                                ? 'bg-emerald-50 text-emerald-600 border border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-400 dark:border-emerald-800/40' 
                                : v.margem >= 15 
                                ? 'bg-amber-50 text-amber-600 border border-amber-200 dark:bg-amber-950/30 dark:text-amber-400 dark:border-amber-800/40' 
                                : 'bg-rose-50 text-rose-600 border border-rose-200 dark:bg-rose-950/30 dark:text-rose-400 dark:border-rose-800/40'
                            }`}>
                              {(v.margem || 0).toFixed(1)}%
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="analitico-vendas-print-pages" aria-hidden="true">
                {splitRowsForPrint(sortedAndFilteredVendas).map((pageRows, pageIndex) => (
                  <div className="analitico-venda-print-page" key={`print-page-${pageIndex}`}>
                    <table className="w-full border-collapse text-left">
                      <thead>
                        <tr>
                          <th>Venda</th><th>Data</th><th>Cliente</th><th>Profissional</th>
                          <th>Produtos</th><th>Serviços</th><th>Faturamento total</th><th>CMV</th>
                          <th>Comissão</th><th>Taxas</th><th>Resultado operacional</th><th>Margem</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pageRows.map((v, index) => (
                          <tr key={`${v.numero}-${index}`}>
                            <td>{v.numero}</td><td>{formatAgendaDate(v.data)}</td>
                            <td>{v.cliente || "—"}</td><td>{v.profissional || "—"}</td>
                            <td>{fmtBRL(v.valor_produtos)}</td><td>{fmtBRL(v.valor_servicos)}</td>
                            <td>{fmtBRL(v.faturamento_total)}</td><td>{fmtBRL(v.cmv)}</td>
                            <td>{fmtBRL(v.comissao)}</td><td>{fmtBRL(v.taxas)}</td>
                            <td>{fmtBRL(v.resultado_operacional)}</td><td>{(v.margem || 0).toFixed(1)}%</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ))}
              </div>

            </div>
          )}
        </TabsContent>
        <TabsContent value="estoque_atual">
          {renderEstoqueReport("estoque_atual")}
        </TabsContent>
        <TabsContent value="estoque_movimentacao">
          {renderEstoqueReport("estoque_movimentacao")}
        </TabsContent>
        <TabsContent value="estoque_abaixo_minimo">
          {renderEstoqueReport("estoque_abaixo_minimo")}
        </TabsContent>
        <TabsContent value="estoque_sem_estoque">
          {renderEstoqueReport("estoque_sem_estoque")}
        </TabsContent>
        <TabsContent value="estoque_valorizacao">
          {renderEstoqueReport("estoque_valorizacao")}
        </TabsContent>
        <TabsContent value="estoque_consumo_insumos">
          {renderEstoqueReport("estoque_consumo_insumos")}
        </TabsContent>
        <TabsContent value="estoque_mais_movimentados">
          {renderEstoqueReport("estoque_mais_movimentados")}
        </TabsContent>
        <TabsContent value="estoque_sem_movimentacao">
          {renderEstoqueReport("estoque_sem_movimentacao")}
        </TabsContent>
        <TabsContent value="estoque_historico_ajustes">
          {renderEstoqueReport("estoque_historico_ajustes")}
        </TabsContent>
        <TabsContent value="estoque_inventario">
          {renderEstoqueReport("estoque_inventario")}
        </TabsContent>
        <TabsContent value="estoque_perdas_quebras">
          {renderEstoqueReport("estoque_perdas_quebras")}
        </TabsContent>
        <TabsContent value="estoque_entradas">
          {renderEstoqueReport("estoque_entradas")}
        </TabsContent>
        <TabsContent value="estoque_variacao_preco">
          {renderEstoqueReport("estoque_variacao_preco")}
        </TabsContent>
        <TabsContent value="agendamentos_cancelados">
          {renderCanceladosReport()}
        </TabsContent>
      </Tabs>
    )}
      {/* Rentabilidade Detail Dialog */}
      <Dialog open={rentabilidadeDetailOpen} onOpenChange={setRentabilidadeDetailOpen}>
        <DialogContent className="sm:max-w-5xl md:max-w-6xl lg:max-w-7xl max-h-[90vh] overflow-y-auto w-[96vw] rounded-xl p-3.5 sm:p-6 md:p-8 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-100">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base sm:text-xl md:text-2xl font-semibold text-[#3A4F4A] dark:text-[#EAF0EE]">
              <TrendingUp className="w-5 h-5 sm:w-6 sm:h-6 text-[#84A59D]" />
              <span>Detalhamento: {detailType === 'servico' ? selectedDetailItem?.servico_nome : selectedDetailItem?.produto_nome}</span>
            </DialogTitle>
            <p className="text-xs sm:text-sm text-zinc-500 mt-1">
              Análise individual e composição dos lançamentos no período de {from ? formatAgendaDate(from) : ''} a {to ? formatAgendaDate(to) : ''}.
            </p>
          </DialogHeader>

          {selectedDetailItem && (
            <div className="space-y-4 sm:space-y-6 my-3 sm:my-4">
              {/* Summary Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3">
                <div className="bg-zinc-50 dark:bg-zinc-950 p-3 sm:p-4 border border-zinc-200 dark:border-zinc-800 rounded-xl">
                  <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-zinc-400">Quantidade</span>
                  <div className="text-lg sm:text-2xl font-display font-bold text-zinc-800 dark:text-zinc-100 mt-1">
                    {(selectedDetailItem.quantidade || 0).toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 3 })}
                  </div>
                </div>
                <div className="bg-zinc-50 dark:bg-zinc-950 p-3 sm:p-4 border border-zinc-200 dark:border-zinc-800 rounded-xl">
                  <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-zinc-400">Faturamento Bruto</span>
                  <div className="text-lg sm:text-2xl font-display font-bold text-zinc-800 dark:text-zinc-100 mt-1">{fmtBRL(selectedDetailItem.faturamento)}</div>
                </div>
                <div className="bg-zinc-50 dark:bg-zinc-950 p-3 sm:p-4 border border-zinc-200 dark:border-zinc-800 rounded-xl">
                  <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-zinc-400">{detailType === 'servico' ? 'Insumos' : 'CMV'}</span>
                  <div className="text-lg sm:text-2xl font-display font-bold text-rose-500 mt-1">{fmtBRL(detailType === 'servico' ? selectedDetailItem.insumos : selectedDetailItem.cmv)}</div>
                </div>
                <div className="bg-zinc-50 dark:bg-zinc-950 p-3 sm:p-4 border border-zinc-200 dark:border-zinc-800 rounded-xl">
                  <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-zinc-400">Resultado Operacional</span>
                  <div className={`text-lg sm:text-2xl font-display font-bold mt-1 ${selectedDetailItem.resultado_operacional >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>{fmtBRL(selectedDetailItem.resultado_operacional)}</div>
                </div>
                <div className="bg-zinc-50 dark:bg-zinc-950 p-3 sm:p-4 border border-zinc-200 dark:border-zinc-800 rounded-xl col-span-2 sm:col-span-1">
                  <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-zinc-400">Margem Real</span>
                  <div className="mt-1">
                    <span className={`px-2 py-0.5 rounded text-xs font-bold font-mono ${
                      selectedDetailItem.margem >= (detailType === 'servico' ? 50 : 40)
                        ? 'bg-emerald-50 text-emerald-600 border border-emerald-200'
                        : selectedDetailItem.margem >= (detailType === 'servico' ? 20 : 15)
                        ? 'bg-amber-50 text-amber-600 border border-amber-200'
                        : 'bg-rose-50 text-rose-600 border border-rose-200'
                    }`}>
                      {(selectedDetailItem.margem || 0).toFixed(1)}%
                    </span>
                  </div>
                </div>
              </div>

              {/* Table of Launches */}
              <div className="space-y-2">
                <h3 className="font-display text-xs sm:text-sm font-bold uppercase tracking-wider text-zinc-400">Composição dos Lançamentos</h3>
                {detailLaunches.length === 0 ? (
                  <div className="py-12 text-center text-zinc-400 text-xs sm:text-sm border border-zinc-200 dark:border-zinc-800 rounded-xl bg-white dark:bg-zinc-900 shadow-sm">
                    Nenhum lançamento encontrado para este item no período.
                  </div>
                ) : (
                  <>
                    {/* Mobile View: Launch Cards */}
                    <div className="md:hidden space-y-2.5 max-h-[45vh] overflow-y-auto pr-1">
                      {detailLaunches.map((launch, idx) => {
                        const l_margem = launch.faturamento > 0 ? ((launch.resultado_operacional / launch.faturamento) * 100) : 0;
                        return (
                          <div key={idx} className="bg-zinc-50/70 dark:bg-zinc-950/70 border border-zinc-200 dark:border-zinc-800 rounded-xl p-3 text-xs space-y-2 shadow-xs">
                            <div className="flex items-center justify-between border-b border-zinc-200/60 dark:border-zinc-800 pb-2">
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-zinc-500 text-[11px]">
                                  {launch.data ? formatAgendaDate(launch.data) : '-'}
                                </span>
                                <span className="font-semibold text-zinc-800 dark:text-zinc-150">
                                  #{launch.numero || '-'}
                                </span>
                              </div>
                              <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold font-mono ${
                                l_margem >= (detailType === 'servico' ? 50 : 40)
                                  ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400'
                                  : l_margem >= (detailType === 'servico' ? 20 : 15)
                                  ? 'bg-amber-50 text-amber-600 dark:bg-amber-950/40 dark:text-amber-400'
                                  : 'bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400'
                              }`}>
                                {l_margem.toFixed(1)}%
                              </span>
                            </div>

                            <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[11px]">
                              <div>
                                <span className="text-[10px] text-zinc-400 block uppercase font-medium">Cliente</span>
                                <span className="text-zinc-700 dark:text-zinc-300 truncate block font-medium" title={launch.cliente}>
                                  {launch.cliente || '-'}
                                </span>
                              </div>
                              <div>
                                <span className="text-[10px] text-zinc-400 block uppercase font-medium">Profissional</span>
                                <span className="text-zinc-700 dark:text-zinc-300 truncate block font-medium" title={launch.profissional}>
                                  {launch.profissional || '-'}
                                </span>
                              </div>
                            </div>

                            <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-zinc-200/60 dark:border-zinc-800 text-[10px]">
                              <div>
                                <span className="text-zinc-400 block uppercase font-medium">Faturamento</span>
                                <span className="font-mono font-semibold text-zinc-800 dark:text-zinc-100">{fmtBRL(launch.faturamento)}</span>
                              </div>
                              <div>
                                <span className="text-zinc-400 block uppercase font-medium">{detailType === 'servico' ? 'Insumos' : 'CMV'}</span>
                                <span className="font-mono text-rose-500 font-medium">{fmtBRL(detailType === 'servico' ? launch.insumos : launch.cmv)}</span>
                              </div>
                              <div>
                                <span className="text-zinc-400 block uppercase font-medium">Resultado</span>
                                <span className={`font-mono font-bold ${launch.resultado_operacional >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                                  {fmtBRL(launch.resultado_operacional)}
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Desktop View: Launch Table */}
                    <div className="hidden md:block overflow-x-auto border border-zinc-200 dark:border-zinc-800 rounded-xl max-h-[45vh] overflow-y-auto shadow-sm">
                      <table className="mobile-record-table w-full text-xs text-left border-collapse min-w-[850px]">
                        <thead className="bg-zinc-50 dark:bg-zinc-950 border-b border-zinc-200 dark:border-zinc-800 text-[10px] uppercase font-bold text-zinc-500 tracking-wider">
                          <tr>
                            <th className="px-4 py-3">Data</th>
                            <th className="px-4 py-3">Nº Venda/Agendamento</th>
                            <th className="px-4 py-3 font-medium">Cliente</th>
                            <th className="px-4 py-3 font-medium">Profissional</th>
                            {detailType === 'produto' && <th className="px-4 py-3 text-center">Qtd</th>}
                            <th className="px-4 py-3 text-right">Faturamento</th>
                            <th className="px-4 py-3 text-right">{detailType === 'servico' ? 'Insumos' : 'CMV'}</th>
                            <th className="px-4 py-3 text-right">Comissão</th>
                            <th className="px-4 py-3 text-right">Taxas</th>
                            <th className="px-4 py-3 text-right">Resultado</th>
                            <th className="px-4 py-3 text-center">Margem</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800 font-medium">
                          {detailLaunches.map((launch, idx) => {
                            const l_margem = launch.faturamento > 0 ? ((launch.resultado_operacional / launch.faturamento) * 100) : 0;
                            return (
                              <tr key={idx} className="hover:bg-zinc-50/50 dark:hover:bg-zinc-900/30">
                                <td data-label="Data" className="px-4 py-3 whitespace-nowrap text-zinc-500 font-mono">
                                  {launch.data ? formatAgendaDate(launch.data) : '-'}
                                </td>
                                <td data-label="Nº Venda/Agendamento" className="px-4 py-3 font-semibold text-zinc-800 dark:text-zinc-150">
                                  {launch.numero || '-'}
                                </td>
                                <td data-label="Cliente" className="px-4 py-3 text-zinc-700 dark:text-zinc-300 truncate max-w-[120px]" title={launch.cliente}>
                                  {launch.cliente}
                                </td>
                                <td data-label="Profissional" className="px-4 py-3 text-zinc-650 dark:text-zinc-350 truncate max-w-[120px]" title={launch.profissional}>
                                  {launch.profissional}
                                </td>
                                {detailType === 'produto' && (
                                  <td data-label="Qtd" className="px-4 py-3 text-center font-mono font-semibold text-zinc-700 dark:text-zinc-300">
                                    {(launch.quantidade || 0).toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 3 })}
                                  </td>
                                )}
                                <td data-label="Faturamento" className="px-4 py-3 text-right font-mono font-semibold text-zinc-800 dark:text-zinc-100">
                                  {fmtBRL(launch.faturamento)}
                                </td>
                                <td data-label="Ações" className="px-4 py-3 text-right font-mono text-rose-500">
                                  {fmtBRL(detailType === 'servico' ? launch.insumos : launch.cmv)}
                                </td>
                                <td data-label="Comissão" className="px-4 py-3 text-right font-mono text-amber-600">
                                  {fmtBRL(launch.comissao)}
                                </td>
                                <td data-label="Taxas" className="px-4 py-3 text-right font-mono text-amber-700">
                                  {fmtBRL(launch.taxas)}
                                </td>
                                <td data-label="Resultado" className={`px-4 py-3 text-right font-mono font-bold ${launch.resultado_operacional >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                                  {fmtBRL(launch.resultado_operacional)}
                                </td>
                                <td data-label="Margem" className="px-4 py-3 text-center font-mono">
                                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                    l_margem >= (detailType === 'servico' ? 50 : 40)
                                      ? 'bg-emerald-50 text-emerald-600'
                                      : l_margem >= (detailType === 'servico' ? 20 : 15)
                                      ? 'bg-amber-50 text-amber-600'
                                      : 'bg-rose-50 text-rose-600'
                                  }`}>
                                    {l_margem.toFixed(1)}%
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>

            </div>
          )}

          <DialogFooter>
            <Button onClick={() => setRentabilidadeDetailOpen(false)} className="bg-[#84A59D] hover:bg-[#6F9189] text-white text-xs px-4 h-9 rounded-lg">
              Fechar Detalhes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Consumo de Insumo Detail Dialog */}
      <Dialog open={consumoDetailOpen} onOpenChange={setConsumoDetailOpen}>
        <DialogContent className="sm:max-w-4xl md:max-w-5xl lg:max-w-6xl max-h-[90vh] overflow-y-auto w-[96vw] rounded-xl p-6 md:p-8 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-100">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl md:text-2xl font-semibold text-[#3A4F4A] dark:text-[#EAF0EE]">
              <Package className="w-6 h-6 text-[#84A59D]" />
              <span>Detalhamento de Consumo: {selectedConsumoItem?.produto_nome}</span>
            </DialogTitle>
            <p className="text-xs sm:text-sm text-zinc-500 mt-1">
              Histórico completo de utilização do insumo no período selecionado.
            </p>
          </DialogHeader>

          {selectedConsumoItem && (
            <div className="space-y-6 my-4">
              {/* Summary Cards */}
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-zinc-50 dark:bg-zinc-950 p-4 border border-zinc-200 dark:border-zinc-800 rounded-xl">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">Quantidade Total</span>
                  <div className="text-2xl font-display font-bold text-zinc-800 dark:text-zinc-100 mt-1">
                    {formatReportQuantidade(selectedConsumoItem.quantidade, selectedConsumoItem)}
                  </div>
                </div>
                <div className="bg-zinc-50 dark:bg-zinc-950 p-4 border border-zinc-200 dark:border-zinc-800 rounded-xl">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">Custo Total Consumido</span>
                  <div className="text-2xl font-display font-bold text-orange-500 mt-1">
                    {fmtBRL(selectedConsumoItem.valor_total_custo)}
                  </div>
                </div>
              </div>

              {/* Table of Launches */}
              <div className="space-y-2">
                <h3 className="font-display text-sm font-bold uppercase tracking-wider text-zinc-400">Lançamentos no Período</h3>
                {(selectedConsumoItem.launches || []).length === 0 ? (
                  <div className="py-12 text-center text-zinc-400 text-sm border border-zinc-200 dark:border-zinc-800 rounded-xl bg-white dark:bg-zinc-900 shadow-sm">
                    Nenhum lançamento encontrado para este insumo.
                  </div>
                ) : (
                  <div className="overflow-x-auto border border-zinc-200 dark:border-zinc-800 rounded-xl max-h-[45vh] overflow-y-auto shadow-sm">
                    <table className="mobile-record-table w-full text-xs text-left border-collapse min-w-[750px]">
                      <thead className="bg-zinc-50 dark:bg-zinc-950 border-b border-zinc-200 dark:border-zinc-800 text-[10px] uppercase font-bold text-zinc-500 tracking-wider">
                        <tr>
                          <th className="px-4 py-3">Data</th>
                          <th className="px-4 py-3">Atendimento</th>
                          <th className="px-4 py-3">Serviço</th>
                          <th className="px-4 py-3 text-center">Quantidade Consumida</th>
                          <th className="px-4 py-3 text-right">Valor Unitário</th>
                          <th className="px-4 py-3 text-right">Valor Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800 font-medium">
                        {(selectedConsumoItem.launches || []).map((launch, idx) => (
                          <tr key={idx} className="hover:bg-zinc-50/50 dark:hover:bg-zinc-900/30">
                            <td data-label="Data" className="px-4 py-3 whitespace-nowrap text-zinc-500 font-mono">
                              {launch.data ? formatAgendaDateTime(launch.data) : '-'}
                            </td>
                            <td data-label="Atendimento" className="px-4 py-3 text-zinc-800 dark:text-zinc-150 font-mono">
                              {launch.agendamento_numero ? String(launch.agendamento_numero).padStart(6, '0') + ' | S' : '-'}
                            </td>
                            <td data-label="Serviço" className="px-4 py-3 text-zinc-800 dark:text-zinc-150 font-semibold">
                              {launch.servico_nome || '-'}
                            </td>
                            <td data-label="Quantidade Consumida" className="px-4 py-3 text-center font-mono text-zinc-700 dark:text-zinc-300">
                              {formatReportQuantidade(launch.quantidade, launch)}
                            </td>
                            <td data-label="Valor Unitário" className="px-4 py-3 text-right font-mono text-zinc-650 dark:text-zinc-350">
                              {fmtBRL(launch.custo_unitario)}
                            </td>
                            <td data-label="Valor Total" className="px-4 py-3 text-right font-mono font-bold text-zinc-800 dark:text-zinc-100">
                              {fmtBRL(launch.custo_total || launch.valor_total_custo)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          <DialogFooter>
            <Button onClick={() => setConsumoDetailOpen(false)} className="bg-[#84A59D] hover:bg-[#6F9189] text-white text-xs px-4 h-9 rounded-lg">
              Fechar Detalhes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )}
</div>
);
}

const Row = ({ label, value, bold, negative, highlight }) => (
  <div className={`flex items-center justify-between py-1 ${bold ? "text-base font-semibold" : "text-sm"} ${highlight ? "text-[#3A4F4A] dark:text-[#EAF0EE]" : ""}`}>
    <span className="text-zinc-600 dark:text-zinc-300 font-medium">{label}</span>
    <span className={`font-display ${bold ? "text-xl font-bold" : ""} ${negative ? "text-rose-600 dark:text-rose-400" : "text-zinc-800 dark:text-zinc-150"} ${highlight ? "text-2xl text-[#3A4F4A] dark:text-[#EAF0EE]" : ""}`}>{fmtBRL(value)}</span>
  </div>
);

const DRE_Row = ({ label, value, bold, negative, highlight, onClick }) => (
  <div 
    onClick={onClick}
    role={onClick ? 'button' : undefined}
    tabIndex={onClick ? 0 : undefined}
    onKeyDown={onClick ? event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onClick(); } } : undefined}
    className={`flex items-center justify-between py-1.5 px-2 rounded-lg transition-all ${bold ? "text-base font-semibold" : "text-sm"} ${onClick ? "hover:bg-zinc-50 dark:hover:bg-zinc-900/50 cursor-pointer group" : ""} ${highlight ? "text-[#3A4F4A] dark:text-[#EAF0EE] bg-[#EAF0EE]/30 dark:bg-[#3A4F4A]/20 border border-[#EAF0EE]/60 dark:border-[#3A4F4A]/30 font-bold" : ""}`}
  >
    <span className={`text-zinc-600 dark:text-zinc-300 font-medium ${onClick ? "group-hover:text-[#3A4F4A] dark:group-hover:text-[#EAF0EE] group-hover:font-semibold" : ""}`}>
      {label}
      {onClick && <span className="ml-1.5 underline text-[10px] font-normal text-[#84A59D]">(Ver Detalhes)</span>}
    </span>
    <span className={`font-display ${bold ? "text-xl font-bold" : ""} ${negative ? "text-rose-600 dark:text-rose-400" : "text-zinc-800 dark:text-zinc-150"} ${highlight ? "text-2xl text-[#3A4F4A] dark:text-[#EAF0EE]" : ""}`}>{fmtBRL(value)}</span>
  </div>
);

const HelpSection = ({ title, children }) => (
  <div className="space-y-1.5 pb-4 border-b border-zinc-100 last:border-0 last:pb-0 dark:border-zinc-800">
    <h4 className="text-[10px] uppercase font-bold text-zinc-400 tracking-wider font-display">{title}</h4>
    <div className="text-xs text-zinc-600 dark:text-zinc-350 leading-relaxed space-y-2">{children}</div>
  </div>
);

const renderHelpContent = (reportId, comparativo) => {
  switch (reportId) {
    case "comparativo_desempenho":
      return (
        <div className="space-y-4 py-2 text-zinc-700 dark:text-zinc-300">
          <HelpSection title="Objetivo do Relatório">
            <p>Compare dois períodos para entender se o faturamento mudou porque o salão realizou mais atendimentos e vendas ou porque o valor médio por operação mudou.</p>
            <p>Abra o ícone de ajuda de cada indicador para conferir os valores dos dois períodos. Os valores dos cartões seguem os filtros selecionados.</p>
          </HelpSection>
          <HelpSection title="Critérios e filtros">
            <p>Serviços usam a data do atendimento e consideram registros concluídos. Produtos usam a data da venda e consideram vendas pagas. O filtro profissional inclui o profissional/auxiliar do serviço e o vendedor do produto.</p>
            <p>Quando uma venda está vinculada a um atendimento, os dois valores entram no faturamento, mas a quantidade e o ticket médio consideram uma única operação.</p>
          </HelpSection>
          <HelpSection title="Interatividade e exportação">
            <p>Clique nas fatias ou barras de mix, categorias, ranking e equipe para detalhar os indicadores e a tabela. Use “Voltar à visão geral” para remover o detalhamento imediatamente, mantendo os períodos e filtros escolhidos.</p>
            <p>O Excel inclui abas de visão geral, itens detalhados, equipe, categorias, ranking e evolução. O PDF abre uma versão própria para impressão com os indicadores, filtros e tabelas do relatório.</p>
          </HelpSection>
          <HelpSection title="Taxa de Conversão">
            <AjudaIndicador indicador="taxa_conversao" dados={comparativo} />
          </HelpSection>
        </div>
      );
    case "faturamento_mensal":
      return (
        <div className="space-y-4 py-2 text-zinc-700 dark:text-zinc-300">
          <HelpSection title="Objetivo do Relatório">
            <p>Compare serviços concluídos e vendas de produtos por mês. O primeiro e o último mês incluem somente os dias do período escolhido.</p>
          </HelpSection>
          <HelpSection title="Como é calculado">
            <p>Cada cliente conta uma vez por dia com atendimento concluído. Se voltar em outro dia, conta novamente.</p>
            <p>O total soma serviços e produtos. A média divide o total pela frequência do mês ou do período. Sem frequência, a média é zero.</p>
          </HelpSection>
        </div>
      );
    case "faturamento_diario":
      return (
        <div className="space-y-4 py-2 text-zinc-700 dark:text-zinc-300">
          <HelpSection title="Objetivo do Relatório">
            <p>Apresenta o movimento por dia da agenda, com quantidade de clientes atendidos, valores de serviços e produtos e ticket médio.</p>
          </HelpSection>
          <HelpSection title="Como é calculado">
            <p><strong>Frequência:</strong> clientes distintos com atendimento concluído no dia. Um mesmo cliente com mais de um atendimento no dia conta uma vez.</p>
            <p><strong>Total:</strong> valor registrado em serviços concluídos somado às vendas de produtos realizadas no dia.</p>
            <p><strong>Média:</strong> total do dia dividido pela frequência. O total do período soma as frequências diárias; a média do período é o total do período dividido por essa soma.</p>
          </HelpSection>
        </div>
      );
    case "dre":
      return (
        <div className="space-y-4 py-2 text-zinc-700 dark:text-zinc-300">
          <HelpSection title="Objetivo do Relatório">
            <p>O Demonstrativo de Resultado do Exercício (DRE) apresenta um resumo ordenado das receitas, despesas, custos e encargos tributários/financeiros da empresa em um período de tempo, com o objetivo de apurar o <strong>Lucro Líquido</strong> final.</p>
          </HelpSection>
          <HelpSection title="Quando utilizar">
            <p>Utilize para avaliar a saúde financeira macro do estabelecimento, entender para onde estão indo as despesas e certificar-se de que o preço praticado cobre todos os custos operacionais (fixos e variáveis) com saldo positivo.</p>
          </HelpSection>
          <HelpSection title="Explicação dos Filtros">
            <p><strong>Período (De/Até):</strong> Seleciona os lançamentos efetuados dentro das datas especificadas.</p>
            <p><strong>Categoria:</strong> Filtra despesas operacionais específicas (ex: Água, Aluguel, Luz, etc.).</p>
            <p><strong>Status Financeiro (Competência/Regime):</strong> O relatório usa competência. Pago, pendente e vencido são recortes por situação; não alteram a data de competência nem representam fluxo de caixa. Use Todos para apurar o resultado completo.</p>
          </HelpSection>
          <HelpSection title="Fórmulas Utilizadas">
            <div className="font-mono bg-zinc-50 dark:bg-zinc-950 p-2.5 rounded border border-zinc-150 dark:border-zinc-800 text-[11px] space-y-1">
              <div>• Receita Registrada = Serviços + Vendas Diretas + Outras Receitas (após descontos)</div>
              <div>• Lucro Bruto = Receita Registrada - CMV - Insumos Consumidos</div>
              <div>• Lucro Líquido = Lucro Bruto - Despesas Cadastradas - Comissões - Taxas de Cartão</div>
            </div>
          </HelpSection>
          <HelpSection title="Regras de Negócio">
            <p>Serviços concluídos e vendas pagas usam a data da operação. Contas a pagar e outras receitas usam a data do documento, com vencimento como alternativa. CMV, insumos, comissões e taxas são reconhecidos uma vez; o pagamento da comissão não gera nova despesa. Compras vinculadas à entrada de estoque ficam fora das despesas. Valores sem histórico são sinalizados para conferência.</p>
          </HelpSection>
          <HelpSection title="Exemplo Prático">
            <p>Com R$ 20.000 de receita, R$ 2.000 de CMV e R$ 1.000 de insumos, o lucro bruto é R$ 17.000. Deduzindo R$ 6.000 de despesas cadastradas, R$ 3.000 de comissões e R$ 500 de taxas, o lucro líquido é R$ 7.500.</p>
          </HelpSection>
        </div>
      );
    case "caixa":
      return (
        <div className="space-y-4 py-2 text-zinc-700 dark:text-zinc-300">
          <HelpSection title="Objetivo do Relatório">
            <p>O relatório de Caixa apresenta o fluxo de caixa consolidado e detalhado por profissional, agrupando as entradas financeiras conforme as formas de pagamento utilizadas pelos clientes no período.</p>
          </HelpSection>
          <HelpSection title="Quando utilizar">
            <p>Essencial para a conciliação diária de valores em caixa (fechamento de caixa) e conferência de repasses financeiros recebidos por meios digitais (PIX, Cartão de Crédito/Débito).</p>
          </HelpSection>
          <HelpSection title="Explicação dos Filtros">
            <p><strong>Período (De/Até):</strong> Usa a data do agendamento para serviços e a data da venda para produtos. A data/hora em que o pagamento foi lançado aparece nos detalhes.</p>
            <p><strong>Recebido por:</strong> Filtra pelo usuário que lançou o pagamento. Registros antigos sem essa informação aparecem como Não identificado.</p>
            <p><strong>Profissional:</strong> Filtra por quem executou o serviço ou está associado à venda.</p>
            <p><strong>Forma, origem, cliente e status:</strong> Refinam os lançamentos e atualizam os totais exibidos.</p>
          </HelpSection>
          <HelpSection title="Colunas e Campos Exibidos">
            <p><strong>Forma de Pagamento:</strong> Modalidade do recebimento (Dinheiro, PIX, Cartão de Crédito/Débito).</p>
            <p><strong>Data/Hora:</strong> Data da operação de origem. O campo Pagamento lançado em mostra quando o recebimento foi registrado.</p>
            <p><strong>Total recebido:</strong> Valor informado no pagamento antes do troco.</p>
            <p><strong>Valor considerado no caixa:</strong> Valor do pagamento após troco e crédito gerado; taxas de cartão não são descontadas aqui.</p>
            <p><strong>Quantidade de lançamentos:</strong> Número de pagamentos registrados. Operações divididas entre formas de pagamento geram mais de um lançamento.</p>
          </HelpSection>
          <HelpSection title="Regras de Negócio">
            <p>Exibe exclusivamente pagamentos efetivados e conciliados. Caso uma comanda possua múltiplas formas de pagamento, o valor é fracionado e contabilizado respectivamente em cada categoria.</p>
          </HelpSection>
          <HelpSection title="Exemplo Prático">
            <p>Para fechar o caixa físico no fim do dia: filtre pelo dia atual e confira o valor exibido na linha <strong>"Dinheiro"</strong> com o montante em cédulas na gaveta.</p>
          </HelpSection>
        </div>
      );
    case "produtos":
      return (
        <div className="space-y-4 py-2 text-zinc-700 dark:text-zinc-300">
          <HelpSection title="Objetivo do Relatório">
            <p>Apresentar o volume de vendas de produtos físicos de varejo, detalhando faturamento bruto, custos de reposição (CMV) e lucro bruto por produto comercializado.</p>
          </HelpSection>
          <HelpSection title="Quando utilizar">
            <p>Utilize para acompanhar a performance de vendas de produtos, monitorar o giro de estoque do estabelecimento e identificar os produtos mais lucrativos ou mais vendidos.</p>
          </HelpSection>
          <HelpSection title="Explicação dos Filtros">
            <p><strong>Colaborador:</strong> Filtra as vendas realizadas por determinado atendente/vendedor.</p>
            <p><strong>Produto / Categoria:</strong> Filtra as vendas de um item específico ou de uma categoria de produtos.</p>
            <p><strong>Forma de Pagamento / Cliente / Status:</strong> Permite isolar vendas pagas com certa modalidade, adquiridas por um cliente específico ou com determinado status (pago/pendente).</p>
          </HelpSection>
          <HelpSection title="Colunas e Campos Exibidos">
            <p><strong>Produto:</strong> Nome comercial do item.</p>
            <p><strong>Qtd:</strong> Quantidade física vendida (pode expressar frações dependendo da unidade de medida).</p>
            <p><strong>Faturamento:</strong> Receita bruta gerada pelas vendas daquele produto.</p>
            <p><strong>Custo Total (CMV):</strong> Custo total de aquisição/estoque das mercadorias vendidas.</p>
            <p><strong>Lucro Bruto:</strong> Faturamento - Custo Total.</p>
            <p><strong>Margem (%):</strong> Percentual de retorno obtido sobre o preço de venda.</p>
          </HelpSection>
          <HelpSection title="Fórmulas Utilizadas">
            <div className="font-mono bg-zinc-50 dark:bg-zinc-950 p-2.5 rounded border border-zinc-150 dark:border-zinc-800 text-[11px] space-y-1">
              <div>• Custo Total (CMV) = Quantidade Vendida × Custo de Compra Unitário</div>
              <div>• Lucro Bruto = Faturamento - Custo Total (CMV)</div>
              <div>• Margem (%) = (Lucro Bruto / Faturamento) × 100</div>
            </div>
          </HelpSection>
        </div>
      );
    case "servicos":
      return (
        <div className="space-y-4 py-2 text-zinc-700 dark:text-zinc-300">
          <HelpSection title="Objetivo do Relatório">
            <p>Analisar o volume de execução dos serviços prestados pelo estabelecimento, avaliando o faturamento total, ticket médio e tempo total consumido da agenda.</p>
          </HelpSection>
          <HelpSection title="Quando utilizar">
            <p>Para identificar quais serviços são os carros-chefes do salão, mensurar a produtividade de tempo da equipe e analisar o valor médio cobrado por procedimento.</p>
          </HelpSection>
          <HelpSection title="Explicação dos Filtros">
            <p><strong>Profissional:</strong> Filtra serviços realizados por um profissional específico.</p>
            <p><strong>Serviço:</strong> Isola a análise para um procedimento específico.</p>
            <p><strong>Status:</strong> Permite filtrar apenas serviços concluídos, agendados ou cancelados.</p>
          </HelpSection>
          <HelpSection title="Colunas e Campos Exibidos">
            <p><strong>Qtd:</strong> Quantidade de execuções finalizadas.</p>
            <p><strong>Faturamento:</strong> Receita bruta total gerada por aquele serviço.</p>
            <p><strong>Ticket Médio:</strong> Valor médio por atendimento (Faturamento / Qtd).</p>
            <p><strong>Duração Média:</strong> Tempo médio configurado na ficha do serviço para cada execução (em minutos).</p>
            <p><strong>Tempo Total:</strong> Soma de todas as horas dedicadas a este serviço.</p>
          </HelpSection>
        </div>
      );
    case "resultado_consolidado":
      return (
        <div className="space-y-4 py-2 text-zinc-700 dark:text-zinc-300">
          <HelpSection title="Objetivo do Relatório">
            <p>O relatório de Resultado Consolidado apresenta uma visão clara e unificada do resultado financeiro operacional direto, englobando todas as receitas obtidas com produtos e serviços frente aos custos de CMV, comissões de profissionais e taxas de cartão.</p>
          </HelpSection>
          <HelpSection title="Quando utilizar">
            <p>Essencial para apurar a rentabilidade da operação do salão (DRE operacional ou de contribuição) antes da dedução das despesas administrativas ou custos fixos.</p>
          </HelpSection>
          <HelpSection title="Definição dos Indicadores">
            <p><strong>Faturamento Total:</strong> Soma de todas as receitas de serviços prestados e produtos vendidos.</p>
            <p><strong>CMV (Custo de Mercadoria Vendida):</strong> Custo de aquisição do estoque de produtos vendidos mais o valor proporcional de insumos consumidos nos serviços executados.</p>
            <p><strong>Comissões:</strong> Montante devido aos profissionais parceiros como comissão direta de atendimentos e vendas.</p>
            <p><strong>Taxas Financeiras:</strong> Custos de intermediação cobrados pelas credenciadoras de cartão (Crédito, Débito, PIX, etc.).</p>
            <p><strong>Resultado Operacional:</strong> Faturamento total restante após deduzidos CMV, Comissões e Taxas.</p>
            <p><strong>Margem Operacional:</strong> Percentual de lucratividade líquida da operação (Resultado Operacional dividido pelo Faturamento).</p>
          </HelpSection>
          <HelpSection title="Fórmulas Utilizadas">
            <div className="font-mono bg-zinc-50 dark:bg-zinc-950 p-2.5 rounded border border-zinc-150 dark:border-zinc-800 text-[11px] space-y-1">
              <div>• Faturamento Total = Receita Serviços + Receita Produtos</div>
              <div>• Resultado Operacional = Faturamento - CMV - Comissões - Taxas de Cartão</div>
              <div>• Margem Operacional = (Resultado Operacional / Faturamento Total) × 100</div>
            </div>
          </HelpSection>
          <HelpSection title="Exemplo Prático">
            <p>Se a sua receita total foi R$ 10.000, o CMV de estoque foi R$ 1.500, as comissões pagas aos colaboradores somaram R$ 4.000, e as taxas de cartão foram R$ 300: o seu Resultado Operacional é de R$ 4.200, representando uma Margem Operacional de 42%.</p>
          </HelpSection>
        </div>
      );
    case "rentabilidade_servicos":
      return (
        <div className="space-y-4 py-2 text-zinc-700 dark:text-zinc-300">
          <HelpSection title="Objetivo do Relatório">
            <p>Apresentar a rentabilidade líquida individual de cada tipo de serviço oferecido, permitindo avaliar quais procedimentos geram maior margem de lucro após as deduções diretas.</p>
          </HelpSection>
          <HelpSection title="Quando utilizar">
            <p>Utilize para revisar a precificação de serviços, planejar descontos ou campanhas de marketing baseadas em margem real, e entender os custos diretos de execução de cada item.</p>
          </HelpSection>
          <HelpSection title="Fórmulas e Rateios">
            <div className="font-mono bg-zinc-50 dark:bg-zinc-950 p-2.5 rounded border border-zinc-150 dark:border-zinc-800 text-[11px] space-y-1">
              <div>• Resultado = Faturamento - Insumos - Comissões - Taxas</div>
              <div>• Margem (%) = (Resultado / Faturamento) × 100</div>
            </div>
            <p className="mt-2"><strong>Insumos:</strong> Custos de produtos utilizados na lavagem, tintura, hidratação, etc. associados à ficha técnica do serviço.</p>
            <p><strong>Taxas:</strong> As taxas financeiras de cartão de crédito/débito são proporcionalizadas em percentual médio conforme a forma de pagamento do atendimento.</p>
          </HelpSection>
          <HelpSection title="Exemplo Prático de Interpretação">
            <p>Se o serviço "Tintura" gera R$ 3.000 de faturamento, deduz R$ 500 de insumos, R$ 1.200 de comissões e R$ 100 de taxas: o resultado gerado é de R$ 1.200 (Margem de 40%). Se "Corte de Cabelo" não consome insumos e possui margem de 55%, este último é individualmente mais lucrativo por atendimento.</p>
          </HelpSection>
        </div>
      );
    case "rentabilidade_produtos":
      return (
        <div className="space-y-4 py-2 text-zinc-700 dark:text-zinc-300">
          <HelpSection title="Objetivo do Relatório">
            <p>O relatório de Rentabilidade de Produtos analisa a lucratividade individual dos produtos físicos vendidos diretamente aos clientes, abatendo o CMV, a comissão de vendas e as taxas de transação.</p>
          </HelpSection>
          <HelpSection title="Quando utilizar">
            <p>Utilize para identificar produtos que possuem margens de lucro muito baixas ou negativas (possivelmente por custo de aquisição elevado ou precificação incorreta) e negociar melhores preços com fornecedores.</p>
          </HelpSection>
          <HelpSection title="Fórmulas Utilizadas">
            <div className="font-mono bg-zinc-50 dark:bg-zinc-950 p-2.5 rounded border border-zinc-150 dark:border-zinc-800 text-[11px] space-y-1">
              <div>• Resultado = Faturamento - CMV - Comissões - Taxas</div>
              <div>• Margem (%) = (Resultado / Faturamento) × 100</div>
            </div>
            <p className="mt-2"><strong>CMV:</strong> O custo de aquisição do lote do produto baixado no estoque ao registrar a venda.</p>
          </HelpSection>
          <HelpSection title="Como Interpretar">
            <p>Foque nos produtos com maior volume de venda (Qtd) e maior Margem (%). Itens com alta quantidade mas baixíssima margem geram esforço operacional, mas pouco retorno financeiro efetivo.</p>
          </HelpSection>
        </div>
      );
    case "cartoes":
      return (
        <div className="space-y-4 py-2 text-zinc-700 dark:text-zinc-300">
          <HelpSection title="Objetivo do Relatório">
            <p>O relatório de Cartões apresenta um extrato analítico das transações realizadas por cartão (crédito e débito) no período selecionado, facilitando a conciliação de adquirentes, controle de taxas aplicadas e previsão de recebimento de saldos liquidados.</p>
          </HelpSection>
          <HelpSection title="Quando utilizar">
            <p>Utilize para conferir os descontos de taxas cobradas pelas adquirentes (maquininhas), acompanhar a data prevista para o depósito dos valores na conta bancária da empresa, e conciliar a origem de cada pagamento com seu respectivo atendimento ou venda de produtos.</p>
          </HelpSection>
          <HelpSection title="Explicação dos Filtros">
            <p><strong>Período (De/Até):</strong> Filtra transações cuja data de venda/pagamento ocorreu no intervalo selecionado.</p>
            <p><strong>Adquirente:</strong> Permite isolar transações de uma maquininha/credenciadora específica ou identificar transações legadas sem adquirente definida.</p>
            <p><strong>Tipo de Cartão:</strong> Filtra as vendas entre Crédito e Débito.</p>
            <p><strong>Forma de Pagamento:</strong> Permite isolar por uma modalidade de pagamento específica cadastrada.</p>
          </HelpSection>
          <HelpSection title="Significado das Colunas">
            <p><strong>Data / Hora:</strong> Data e horário exatos em que a transação foi realizada.</p>
            <p><strong>Origem:</strong> Identificador do registro de origem da transação, exibido no formato <code>000189 | S</code> (para Atendimento/Serviço) ou <code>000189 | V</code> (para Venda de Produtos).</p>
            <p><strong>Forma de Pagamento:</strong> Modalidade do cartão e a descrição da taxa associada.</p>
            <p><strong>Tipo:</strong> Indica se a transação foi no crédito ou no débito.</p>
            <p><strong>Adquirente / Bandeira:</strong> Empresa credenciadora e bandeira do cartão do cliente.</p>
            <p><strong>Parcelas:</strong> Número de parcelas da venda no crédito (ex: 1x, 2x, etc.).</p>
            <p><strong>Taxa %:</strong> Percentual de taxa contratado para aquela forma de pagamento/adquirente.</p>
            <p><strong>Valor Bruto:</strong> Valor total cobrado do cliente.</p>
            <p><strong>Taxa Cobrada:</strong> Valor em reais descontado pela adquirente.</p>
            <p><strong>Valor Líquido:</strong> Valor final a ser recebido pela empresa (Valor Bruto - Taxa Cobrada).</p>
            <p><strong>Previsão Recebimento:</strong> Data estimada para a liquidação e depósito dos valores em conta.</p>
          </HelpSection>
          <HelpSection title="Fórmulas Utilizadas">
            <div className="font-mono bg-zinc-50 dark:bg-zinc-950 p-2.5 rounded border border-zinc-150 dark:border-zinc-800 text-[11px] space-y-1">
              <div>• Taxa Cobrada = (Valor Bruto × Taxa %) / 100</div>
              <div>• Valor Líquido = Valor Bruto - Taxa Cobrada</div>
            </div>
          </HelpSection>
        </div>
      );
    case "analitico_vendas":
      return (
        <div className="space-y-4 py-2 text-zinc-700 dark:text-zinc-300">
          <HelpSection title="Objetivo do Relatório">
            <p>Fornecer uma listagem analítica transacional de todas as vendas e atendimentos do período, detalhando cada comanda com a respectiva receita, custos, comissões de equipe, taxas bancárias e margem de cada transação.</p>
          </HelpSection>
          <HelpSection title="Quando utilizar">
            <p>Utilize para auditorias detalhadas, conferência de divergências em fechamentos de caixa ou para analisar comandas específicas de clientes.</p>
          </HelpSection>
          <HelpSection title="Significado das Colunas">
            <p><strong>Venda:</strong> Código ou número sequencial identificador da comanda.</p>
            <p><strong>Valor Prod / Serv:</strong> Segmentação do faturamento da venda.</p>
            <p><strong>CMV / Comissão / Taxas:</strong> Descontos diretos associados especificamente a esta comanda.</p>
            <p><strong>Resultado / Margem:</strong> Lucro operacional e eficiência percentual daquela transação individual.</p>
          </HelpSection>
          <HelpSection title="Distribuição das Taxas">
            <p>As taxas financeiras bancárias são calculadas proporcionalmente aos itens da venda a partir da forma de pagamento registrada na baixa da comanda (de acordo com a tabela de taxas de cartão cadastradas no sistema).</p>
          </HelpSection>
          <HelpSection title="Fórmula do Resultado por Venda">
            <div className="font-mono bg-zinc-50 dark:bg-zinc-950 p-2.5 rounded border border-zinc-150 dark:border-zinc-800 text-[11px] space-y-1">
              <div>• Faturamento Venda = Valor Produtos + Valor Serviços</div>
              <div>• Resultado Venda = Faturamento - CMV - Comissão - Taxas Bancárias</div>
            </div>
          </HelpSection>
        </div>
      );
    case "estoque_atual":
      return (
        <div className="space-y-4 py-2 text-zinc-700 dark:text-zinc-300">
          <HelpSection title="Objetivo do Relatório">
            <p>Apresentar a quantidade física atual de cada produto em estoque, comparando-a com o limite mínimo e calculando o valor total sob preço de custo e venda potencial.</p>
          </HelpSection>
          <HelpSection title="Campos Exibidos">
            <p><strong>Quantidade em Estoque:</strong> Quantidade atual em estoque físico.</p>
            <p><strong>Estoque Mínimo:</strong> Quantidade mínima recomendada para evitar a ruptura.</p>
            <p><strong>Custo Unitário / Total:</strong> Custo médio de aquisição do item.</p>
            <p><strong>Preço Venda / Venda Total:</strong> Valor esperado de venda e faturamento bruto total potencial.</p>
          </HelpSection>
        </div>
      );
    case "estoque_movimentacao":
      return (
        <div className="space-y-4 py-2 text-zinc-700 dark:text-zinc-300">
          <HelpSection title="Objetivo do Relatório">
            <p>Rastrear todo o fluxo de entrada, saída e ajuste de estoque físico, garantindo auditoria de qual usuário executou cada movimentação.</p>
          </HelpSection>
          <HelpSection title="Auditoria e Rastreabilidade">
            <p>Este relatório exibe o nome e ID do usuário que autorizou ou gerou a movimentação (ex: vendas automáticas, ajustes manuais ou entradas de fornecedores).</p>
          </HelpSection>
        </div>
      );
    case "estoque_abaixo_minimo":
      return (
        <div className="space-y-4 py-2 text-zinc-700 dark:text-zinc-300">
          <HelpSection title="Objetivo do Relatório">
            <p>Identificar itens com risco de desabastecimento, permitindo planejar compras de reposição antes de interromper serviços ou vendas.</p>
          </HelpSection>
        </div>
      );
    case "estoque_sem_estoque":
      return (
        <div className="space-y-4 py-2 text-zinc-700 dark:text-zinc-300">
          <HelpSection title="Objetivo do Relatório">
            <p>Apresentar a lista de todos os produtos com saldo igual ou inferior a zero no inventário atual.</p>
          </HelpSection>
        </div>
      );
    case "estoque_valorizacao":
      return (
        <div className="space-y-4 py-2 text-zinc-700 dark:text-zinc-300">
          <HelpSection title="Objetivo do Relatório">
            <p>Valorizar financeiramente o estoque com base no custo de aquisição atual, preço de venda de varejo e margem de lucro potencial.</p>
          </HelpSection>
        </div>
      );
    case "estoque_consumo_insumos":
      return (
        <div className="space-y-4 py-2 text-zinc-700 dark:text-zinc-300">
          <HelpSection title="Objetivo do Relatório">
            <p>Apresentar o consumo físico e financeiro de insumos e materiais de uso interno aplicados pelos colaboradores durante a prestação de serviços no período.</p>
          </HelpSection>
        </div>
      );
    case "estoque_mais_movimentados":
      return (
        <div className="space-y-4 py-2 text-zinc-700 dark:text-zinc-300">
          <HelpSection title="Objetivo do Relatório">
            <p>Classificar os produtos de maior giro, destacando o fluxo total (soma de entradas e saídas) para identificar gargalos de logística.</p>
          </HelpSection>
        </div>
      );
    case "estoque_sem_movimentacao":
      return (
        <div className="space-y-4 py-2 text-zinc-700 dark:text-zinc-300">
          <HelpSection title="Objetivo do Relatório">
            <p>Identificar o chamado "estoque parado" ou sem giro no período, que imobiliza capital e corre risco de perda por validade ou depreciação.</p>
          </HelpSection>
        </div>
      );
    case "estoque_historico_ajustes":
      return (
        <div className="space-y-4 py-2 text-zinc-700 dark:text-zinc-300">
          <HelpSection title="Objetivo do Relatório">
            <p>Auditar todas as correções manuais de estoque realizadas no painel administrativo, registrando o usuário, a variação da quantidade e o motivo justificado.</p>
          </HelpSection>
        </div>
      );
    case "estoque_inventario":
      return (
        <div className="space-y-4 py-2 text-zinc-700 dark:text-zinc-300">
          <HelpSection title="Objetivo do Relatório">
            <p>Fornecer uma folha de apoio ou lista digital para que o gerente de estoque faça a conferência física e identifique quebras ou desvios.</p>
          </HelpSection>
        </div>
      );
    case "estoque_perdas_quebras":
      return (
        <div className="space-y-4 py-2 text-zinc-700 dark:text-zinc-300">
          <HelpSection title="Objetivo do Relatório">
            <p>Consolidar e quantificar financeiramente as saídas de estoque justificadas como perdas, quebras, desperdício ou roubo no período.</p>
          </HelpSection>
        </div>
      );
    case "estoque_variacao_preco":
      return (
        <div className="space-y-4 py-2 text-zinc-700 dark:text-zinc-300">
          <HelpSection title="Objetivo do Relatório">
            <p>O Relatório de Variação de Preço de Produtos analisa a oscilação do preço de custo unitário das mercadorias ao longo do tempo, comparando cada nova entrada com o último preço praticado para o mesmo produto.</p>
          </HelpSection>
          <HelpSection title="Quando utilizar">
            <p>Utilize para acompanhar aumentos e reduções nos custos dos fornecedores, subsidiar renegociações de preços de compra, evitar perda de margem de lucro e identificar oscilações atípicas no mercado.</p>
          </HelpSection>
          <HelpSection title="Indicadores e Tendências">
            <p>🔴 <strong>Aumento:</strong> Custo unitário da nota fiscal atual é maior que o último custo registrado.</p>
            <p>🟢 <strong>Redução:</strong> Custo unitário da nota fiscal atual é menor que o último custo registrado.</p>
            <p>⚪ <strong>Mantido:</strong> O preço de custo unitário não sofreu alterações em relação à entrada anterior.</p>
            <p>🔵 <strong>1ª Entrada:</strong> Primeiro registro de entrada cadastrado para o produto no histórico.</p>
          </HelpSection>
        </div>
      );
    case "estoque_entradas":
      return (
        <div className="space-y-4 py-2 text-zinc-700 dark:text-zinc-300">
          <HelpSection title="Objetivo do Relatório">
            <p>Garantir a rastreabilidade completa das entradas de mercadorias no estoque, identificando quem realizou o lançamento (usuário responsável), quando ocorreu, fornecedores, notas fiscais, produtos registrados, quantidades e custos.</p>
          </HelpSection>
          <HelpSection title="Quando utilizar">
            <p>Utilize para auditorias de recebimento de notas fiscais, conferência de custos de aquisição de mercadorias, conciliação com Contas a Pagar e auditoria de responsabilidade operacional por cada lançamento no sistema.</p>
          </HelpSection>
          <HelpSection title="Campos Exibidos">
            <p>Informe o número exato da NF, incluindo zeros à esquerda. Combine com período e fornecedor para distinguir notas com o mesmo número. A busca nos resultados mantém as notas completas.</p>
            <p><strong>Quem Realizou (Responsável):</strong> Nome do usuário autenticado no sistema no momento em que a entrada foi registrada.</p>
            <p><strong>Gerou conta a pagar</strong> indica se a entrada originou uma despesa no financeiro, mesmo que já tenha sido paga ou excluída.</p>
            <p><strong>Emissão e entrada:</strong> A emissão é a data impressa na nota. O período considera a entrada, registrada automaticamente ao confirmar. Notas antigas preservam a data de entrada original e podem não ter emissão informada.</p>
            <p><strong>Nota Fiscal / Série / Fornecedor:</strong> Identificação completa do documento fiscal e fornecedor emissor.</p>
            <p><strong>Itens Registrados:</strong> Lista detalhada com produto, quantidade recebida, custo unitário e subtotal.</p>
          </HelpSection>
        </div>
      );
    case "agendamentos_cancelados":
      return (
        <div className="space-y-4 py-2 text-zinc-700 dark:text-zinc-300">
          <HelpSection title="Objetivo do Relatório">
            <p>Listar e auditar de forma consolidada todos os agendamentos que foram marcados com o status "Cancelado" no período de tempo selecionado.</p>
          </HelpSection>
          <HelpSection title="Quando utilizar">
            <p>Use para monitorar a taxa de cancelamentos, identificar padrões de recusa ou motivos frequentes alegados pelos clientes, e auditar qual funcionário realizou a operação no sistema.</p>
          </HelpSection>
          <HelpSection title="Explicação das Colunas">
            <p><strong>Motivo do Cancelamento:</strong> O texto digitado obrigatoriamente pelo operador ao efetuar o cancelamento.</p>
            <p><strong>Responsável:</strong> O nome do usuário autenticado no sistema que realizou a alteração de status.</p>
            <p><strong>Data/Hora Cancelado:</strong> O registro temporal exato (no fuso local) de quando o status do agendamento foi alterado para Cancelado.</p>
          </HelpSection>
        </div>
      );
    default:
      return <p className="text-xs text-zinc-500">Nenhuma documentação disponível para este relatório.</p>;
  }
};

function DreDetailMetadata({ item, showCalculation = true }) {
  return <div className="mt-1 text-[11px] font-normal text-zinc-500 space-y-0.5">
    {item.cliente_nome && <div>Cliente: <span className="font-semibold text-zinc-700 dark:text-zinc-300">{item.cliente_nome}</span></div>}
    {item.origem && <div>Origem: {item.origem}</div>}
    {item.fornecedor && <div>Fornecedor / cliente: {item.fornecedor}</div>}
    {item.documento && <div>Documento: {item.documento}</div>}
    {item.quantidade != null && <div>Quantidade: {item.quantidade} · Custo unitário: {Number(item.custo_unitario || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 4 })}</div>}
    {showCalculation && item.base_calculo != null && <div>Base: {fmtBRL(item.base_calculo)}{item.percentual != null ? ' · Taxa: ' + item.percentual + '%' : ''}</div>}
    {item.bandeira && <div>Bandeira: {item.bandeira}</div>}
    {item.parcelas != null && <div>Parcelas: {item.parcelas}x</div>}
    {item.valor_liquido != null && <div>Líquido após esta taxa: {fmtBRL(item.valor_liquido)}</div>}
    {item.data_recebimento_prevista && <div>Recebimento previsto: {formatAgendaDate(item.data_recebimento_prevista)}</div>}
    {item.rateado && <div>Base e taxa proporcionais à categoria selecionada.</div>}
    {item.data_pagamento && <div>Data do pagamento: {formatAgendaDate(item.data_pagamento)}</div>}
  </div>;
}
