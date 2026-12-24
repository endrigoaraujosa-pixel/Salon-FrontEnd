import { getAgendaTodayDate } from "../lib/date.js";
import "./EntradaProdutos.css";
import { canViewReport } from "../lib/reportAccess";
import { useAuth } from "../auth";
import React, { useState, useEffect } from "react";
import http from "../api";
import { PageHeader } from "../components/Page";
import SearchableSelect from "../components/SearchableSelect";
import { fornecedorOption, filterFornecedor } from "../lib/fornecedorOptions";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Textarea } from "../components/ui/textarea";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "../components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "../components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../components/ui/table";
import {
  Package, Plus, Trash2, Pencil, X, Check, FileText, CheckCircle,
  DollarSign, ListPlus, ArrowLeft, RefreshCw, TrendingUp
} from "lucide-react";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";

const fmtBRL = (n) => (n || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

function valoresItem(quantidade, custo) {
  const q = Number(quantidade);
  const c = Number(custo);
  if (!Number.isFinite(q) || q <= 0 || Number(q.toFixed(3)) !== q ||
      custo === "" || !Number.isFinite(c) || c < 0 || Number(c.toFixed(2)) !== c ||
      !Number.isSafeInteger(Math.round(q * 1000) * Math.round(c * 100))) return null;
  return { quantidade: q, valor_custo: c, subtotal: Math.round(Math.round(q * 1000) * Math.round(c * 100) / 1000) / 100 };
}

function previsao(total, parcelas) {
  const cents = Math.round(total * 100);
  if (parcelas > cents) return "Reduza o número de parcelas para evitar valores zerados.";
  const base = Math.floor(cents / parcelas);
  const resto = cents % parcelas;
  return resto
    ? `1ª de ${fmtBRL((base + resto) / 100)} e ${parcelas - 1} de ${fmtBRL(base / 100)}`
    : `${parcelas} × ${fmtBRL(base / 100)}`;
}

function ComparacaoCusto({ produtoId, custo, anterior }) {
  const [historico, setHistorico] = useState(null);
  useEffect(() => {
    if (!produtoId || anterior != null) return;
    let ativo = true;
    http.get(`/estoque/ultimo-custo/${produtoId}`)
      .then(({ data }) => { if (ativo) setHistorico({ produtoId, custo: data.custo }); })
      .catch(() => { if (ativo) setHistorico({ produtoId, erro: true }); });
    return () => { ativo = false; };
  }, [produtoId, anterior]);

  if (!produtoId) return null;
  const registro = historico?.produtoId === produtoId ? historico : null;
  if (anterior == null && !registro) return null;
  const base = anterior ?? registro?.custo;
  if (base == null) return <p className="text-xs">{registro?.erro ? "Histórico de custo indisponível." : "Sem entrada anterior."}</p>;
  const delta = Number(custo) - base;
  const percentual = base > 0 ? (delta / base).toLocaleString("pt-BR", {
    style: "percent", minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: "exceptZero"
  }) : null;
  return (
    <p className="text-xs mt-1" aria-live="polite">
      {anterior != null ? "Custo anterior nesta nota" : "Último custo registrado"} {fmtBRL(base)}
      {valoresItem(1, custo) && (
        <strong className={delta > 0 ? "text-amber-700 dark:text-amber-400" : "text-emerald-700 dark:text-emerald-400"}>
          {delta === 0 ? " · Sem alteração" : ` · ${delta > 0 ? "Aumento" : "Redução"} ${percentual ?? fmtBRL(delta)}`}
        </strong>
      )}
    </p>
  );
}

export default function EntradaProdutos() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [produtos, setProdutos] = useState([]);
  const [fornecedores, setFornecedores] = useState([]);
  const [loading, setLoading] = useState(false);

  // Entrada Form States
  const [fornecedorId, setFornecedorId] = useState("");
  const [dataEmissao, setDataEmissao] = useState("");
  const hoje = getAgendaTodayDate();
  const [numeroNota, setNumeroNota] = useState("");
  const [serieNota, setSerieNota] = useState("");
  const [observacoes, setObservacoes] = useState("");

  // Natureza da Operação & Integração Financeira States
  const [naturezaOperacao, setNaturezaOperacao] = useState("compra_prazo");
  const [gerarFinanceiro, setGerarFinanceiro] = useState(true);
  const [qtdParcelas, setQtdParcelas] = useState("1");
  const [vencimentoPrimeiraParcela, setVencimentoPrimeiraParcela] = useState(getAgendaTodayDate());
  const [categoriaDespesa, setCategoriaDespesa] = useState("Suprimentos");

  // Items List
  const [itens, setItens] = useState([]);

  // Current Item Form
  const [selectedProdutoId, setSelectedProdutoId] = useState("");
  const [itemQuantidade, setItemQuantidade] = useState("");
  const [itemValorCusto, setItemValorCusto] = useState("");

  const [edicao, setEdicao] = useState(null);
  const [confirmarLimpeza, setConfirmarLimpeza] = useState(false);
  const [avisoNota, setAvisoNota] = useState(null);
  const produtoRef = React.useRef(null);
  const chaveNota = JSON.stringify([fornecedorId, numeroNota.trim(), serieNota.trim()]);
  const duplicada = avisoNota?.chave === chaveNota && avisoNota.duplicada;
  const editado = edicao && valoresItem(edicao.quantidade, edicao.custo);
  const novoItem = valoresItem(itemQuantidade, itemValorCusto);

  useEffect(() => {
    const [fornecedor_id, numero_nota, serie_nota] = JSON.parse(chaveNota);
    setAvisoNota(null);
    if (!fornecedor_id || !numero_nota || !serie_nota) return;
    let ativo = true;
    // Uma resposta atrasada da pré-consulta não pode desfazer a rejeição do registro.
    const atualizarAviso = resultado => {
      if (ativo) setAvisoNota(atual => atual?.chave === chaveNota && atual.duplicada
        ? atual : { chave: chaveNota, ...resultado });
    };
    const timer = setTimeout(async () => {
      try {
        const { data } = await http.post("/estoque/verificar-nota", { fornecedor_id, numero_nota, serie_nota });
        atualizarAviso({ duplicada: data.duplicada });
      } catch {
        atualizarAviso({ erro: true });
      }
    }, 350);
    return () => { ativo = false; clearTimeout(timer); };
  }, [chaveNota]);

  const confirmarEdicao = () => {
    if (!editado) return toast.error("Informe quantidade positiva com até 3 casas e custo não negativo com até 2 casas.");
    setItens(itens.map((item, i) => i === edicao.index ? { ...item, ...editado } : item));
    setEdicao(null);
  };

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const [prodRes, fornRes] = await Promise.all([
        http.get("/estoque/produtos-entrada"),
        http.get("/fornecedores/opcoes/produtos")
      ]);
      setProdutos(prodRes.data);
      setFornecedores(fornRes.data);
    } catch (error) {
      toast.error("Erro ao carregar dados de produtos e fornecedores.");
    }
  };

  const handleNaturezaChange = (val) => {
    setNaturezaOperacao(val);
    const nonFinancialOps = ["bonificacao", "garantia", "troca", "transferencia"];
    if (nonFinancialOps.includes(val)) {
      setGerarFinanceiro(false);
    } else {
      setGerarFinanceiro(true);
    }
  };

  const handleAddProduto = () => {
    if (!selectedProdutoId) {
      toast.error("Selecione um produto.");
      return;
    }
    if (!novoItem) return toast.error("Informe quantidade positiva com até 3 casas e custo não negativo com até 2 casas.");
    const prod = produtos.find(p => p.id === selectedProdutoId);
    if (!prod) return;

    // Só agrupar com a última linha do produto, preservando a sequência de custos.
    const index = itens.findLastIndex(item => item.produto_id === selectedProdutoId);
    const anterior = itens[index];
    const soma = anterior && anterior.valor_custo === novoItem.valor_custo
      ? valoresItem(Number((anterior.quantidade + novoItem.quantidade).toFixed(3)), novoItem.valor_custo)
      : null;
    // Não perder centavos quando duas linhas fracionadas arredondam separadamente.
    if (soma && Math.round((anterior.subtotal + novoItem.subtotal) * 100) === Math.round(soma.subtotal * 100)) {
      setItens(itens.map((item, i) => i === index ? { ...item, ...soma } : item));
    } else {
      setItens([...itens, {
        produto_id: prod.id,
        produto_nome: prod.nome,
        unidade_medida: prod.unidade_medida || "un",
        ...novoItem
      }]);
    }
    produtoRef.current?.focus();

    setSelectedProdutoId("");
    setItemQuantidade("");
    setItemValorCusto("");
    toast.success("Produto adicionado à lista.");
  };

  const handleRemoveItem = (index) => {
    setItens(itens.filter((_, i) => i !== index));
  };

  const valorTotalNota = itens.reduce((sum, item, i) => {
    const linha = edicao?.index === i && editado ? editado : item;
    return sum + Math.round(linha.subtotal * 100);
  }, 0) / 100;

  const resetAll = () => {
    setEdicao(null);
    setConfirmarLimpeza(false);
    setFornecedorId("");
    setDataEmissao("");
    setNumeroNota("");
    setSerieNota("");
    setObservacoes("");
    setNaturezaOperacao("compra_prazo");
    setGerarFinanceiro(true);
    setQtdParcelas("1");
    setVencimentoPrimeiraParcela(getAgendaTodayDate());
    setCategoriaDespesa("Suprimentos");
    setItens([]);
    setSelectedProdutoId("");
    setItemQuantidade("");
    setItemValorCusto("");
  };

  const handleSaveEntrada = async () => {
    if (edicao || duplicada || loading) return;
    if (selectedProdutoId || itemQuantidade || itemValorCusto) {
      toast.error("Adicione o produto pendente ou limpe os campos do item antes de registrar.");
      return;
    }
    const fornecedor = fornecedores.find(f => f.id === fornecedorId);
    if (!fornecedor) {
      toast.error("Selecione um fornecedor cadastrado.");
      return;
    }
    if (!numeroNota.trim()) {
      toast.error("Por favor, preencha o Número da Nota (NF).");
      return;
    }
    if (!serieNota.trim()) {
      toast.error("Por favor, preencha a Série da Nota Fiscal.");
      return;
    }
    if (!dataEmissao) {
      toast.error("Informe a data de emissão da nota fiscal.");
      return;
    }
    if (dataEmissao > getAgendaTodayDate()) {
      toast.error("A data de emissão da NF não pode ser posterior à data atual.");
      return;
    }
    if (itens.length === 0) {
      toast.error("Adicione pelo menos um produto à entrada.");
      return;
    }

    if (naturezaOperacao === "compra_prazo" && gerarFinanceiro && valorTotalNota > 0 &&
        Number(qtdParcelas) > Math.round(valorTotalNota * 100)) {
      toast.error("Reduza o número de parcelas para evitar valores zerados.");
      return;
    }
    setLoading(true);
    try {
      const payload = {
        fornecedor_id: fornecedor.id,
        fornecedor_nome: fornecedor.nome_razosocial.trim(),
        data_emissao: dataEmissao,
        numero_nota: numeroNota.trim(),
        serie_nota: serieNota.trim(),
        observacoes: observacoes,
        natureza_operacao: naturezaOperacao,
        gerar_financeiro: gerarFinanceiro,
        condicao_pagamento: naturezaOperacao === "compra_prazo" ? "aprazo" : "avista",
        qtd_parcelas: naturezaOperacao === "compra_prazo" && gerarFinanceiro ? Number(qtdParcelas) : 1,
        vencimento_primeira_parcela: vencimentoPrimeiraParcela || undefined,
        categoria_despesa: categoriaDespesa || "Suprimentos",
        itens: itens.map(item => ({
          produto_id: item.produto_id,
          quantidade: item.quantidade,
          valor_custo: item.valor_custo
        }))
      };

      const { data } = await http.post("/estoque/entradas", payload);

      if (naturezaOperacao === "compra_prazo" && data?.entrada?.despesas?.length) {
        const nParc = data.entrada.despesas.length;
        toast.success(`Entrada registrada e ${nParc} parcela(s) em aberto gerada(s) no Contas a Pagar!`);
      } else if (naturezaOperacao === "compra_vista" && data?.entrada?.despesas?.length) {
        toast.success("Entrada registrada e despesa quitada gerada no Contas a Pagar!");
      } else {
        toast.success("Entrada de estoque registrada com sucesso (sem lançamento financeiro)!");
      }

      setLoading(false);
      resetAll();
      navigate("/estoque");
    } catch (error) {
      setLoading(false);
      if (error.response?.data?.code === "NOTA_DUPLICADA") {
        setAvisoNota({ chave: chaveNota, duplicada: true });
      }
      const msg = error.response?.data?.detail || "Erro ao registrar a entrada de produtos.";
      toast.error(msg);
    }
  };

  const fornecedorOptions = fornecedores.map(fornecedorOption);

  const produtoOptions = produtos.map((p) => {
    const qtyPerUnit = Number(p.quantidade_por_unidade || 0);
    const qtyStr = qtyPerUnit > 0
      ? `${Number((p.quantidade_estoque / qtyPerUnit).toFixed(2))} ${p.unidade_medida || 'un'} (${Number(Number(p.quantidade_estoque || 0).toFixed(3))} ${p.unidade_medida_insumo || 'un'})`
      : `${Number(p.quantidade_estoque.toFixed(3))} ${p.unidade_medida || 'un'}`;
    return {
      value: p.id,
      label: `${p.nome} (${p.unidade_medida || "un"}) - Estoque atual: ${qtyStr}`
    };
  });

  return (
    <div className="entrada-page p-4 sm:p-6 lg:p-8 fade-in min-h-screen bg-zinc-50 dark:bg-zinc-950 text-zinc-800 dark:text-zinc-200">
      <PageHeader
        overline="Estoque"
        title="Entrada de Produtos"
        action={
          <div className="entrada-atalhos flex items-center gap-2">
            {canViewReport(user, "estoque_variacao_preco") && (<Button
              variant="outline"
              onClick={() => navigate("/relatorios?tab=estoque_variacao_preco")}
              className="flex items-center gap-1.5 border-zinc-250 dark:border-zinc-850 text-amber-700 dark:text-amber-400 bg-amber-50/50 dark:bg-amber-950/20 hover:bg-amber-100"
            >
              <TrendingUp className="w-4 h-4 text-amber-600" /> Variação de Preços
            </Button>)}
            {canViewReport(user, "estoque_entradas") && (<Button
              variant="outline"
              onClick={() => navigate("/relatorios?tab=estoque_entradas")}
              className="flex items-center gap-1.5 border-zinc-250 dark:border-zinc-850 text-emerald-700 dark:text-emerald-400 bg-emerald-50/50 dark:bg-emerald-950/20 hover:bg-emerald-100"
            >
              <FileText className="w-4 h-4 text-emerald-600" /> Relatório de Entradas
            </Button>)}
            <Button
              variant="outline"
              onClick={() => navigate("/estoque")}
              className="flex items-center gap-1.5 border-zinc-250 dark:border-zinc-850"
            >
              <ArrowLeft className="w-4 h-4" /> Voltar para Estoque
            </Button>
          </div>
        }
      />

      <fieldset disabled={loading} className="min-w-0 space-y-5 mt-4">
          <section className="entrada-painel bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-800 rounded-xl p-5 shadow-sm grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            <h3 className="col-span-full font-semibold flex items-center gap-2"><FileText size={18} /> Dados da nota</h3>
            <div>
              <Label className="text-xs font-semibold text-zinc-650 dark:text-zinc-400">Fornecedor *</Label>
              <div className="mt-1">
                <SearchableSelect contentClassName="entrada-busca"
                  options={fornecedorOptions}
                  value={fornecedorId}
                  onValueChange={setFornecedorId}
                  filterOption={filterFornecedor}
                  placeholder="Selecione o fornecedor *"
                  searchPlaceholder="Pesquisar por nome ou CPF/CNPJ..."
                  emptyText="Nenhum fornecedor encontrado."
                  wrapSelectedLabel
                  wrapOptionLabels
                />
              </div>
            </div>

            <div>
              <Label className="text-xs font-semibold text-zinc-650 dark:text-zinc-400">Natureza da Operação / Tipo *</Label>
              <div className="mt-1">
                <Select value={naturezaOperacao} onValueChange={handleNaturezaChange}>
                  <SelectTrigger className="w-full text-xs font-medium">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                    <SelectItem value="compra_prazo">Compra a Prazo (Gera Contas a Pagar)</SelectItem>
                    <SelectItem value="compra_vista">Compra à Vista (Gera Lançamento Quitado)</SelectItem>
                    <SelectItem value="bonificacao">Bonificação / Brinde (Sem Financeiro)</SelectItem>
                    <SelectItem value="garantia">Reposição em Garantia (Sem Financeiro)</SelectItem>
                    <SelectItem value="troca">Troca / Devolução (Sem Financeiro)</SelectItem>
                    <SelectItem value="transferencia">Transferência entre Unidades (Sem Financeiro)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div>
              <Label className="text-xs font-semibold text-zinc-650 dark:text-zinc-400" htmlFor="data-emissao">Data de emissão da NF *</Label>
              <div className="relative mt-1">
                <Input
                  type="date"
                  id="data-emissao"
                  max={hoje}
                  aria-invalid={dataEmissao > hoje}
                  required
                  value={dataEmissao}
                  onChange={(e) => setDataEmissao(e.target.value)}
                  className="w-full"
                />
                {dataEmissao > hoje && (
                  <p role="alert" className="mt-1 text-xs text-red-600 dark:text-red-400">
                    A data de emissão da NF não pode ser posterior à data atual.
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label className="text-xs font-semibold text-zinc-650 dark:text-zinc-400">Número da Nota (NF) *</Label>
                <Input
                  maxLength={100} value={numeroNota}
                  onChange={(e) => setNumeroNota(e.target.value)}
                  placeholder="Ex: 48921"
                  className="mt-1 font-mono"
                />
              </div>

              <div>
                <Label className="text-xs font-semibold text-zinc-650 dark:text-zinc-400">Série da Nota Fiscal *</Label>
                <Input
                  maxLength={50} value={serieNota}
                  onChange={(e) => setSerieNota(e.target.value)}
                  placeholder="Ex: 1"
                  className="mt-1 font-mono"
                />
              </div>
            </div>

            <div className="md:col-span-2">
              <Label className="text-xs font-semibold text-zinc-650 dark:text-zinc-400">Observações da Entrada</Label>
              <Textarea
                value={observacoes}
                onChange={(e) => setObservacoes(e.target.value)}
                placeholder="Observações complementares..."
                className="mt-1 min-h-10 h-10"
              />
            </div>
            {duplicada && <p role="alert" className="col-span-full text-sm text-red-600 dark:text-red-400">A nota fiscal nº {numeroNota.trim()}, série {serieNota.trim()}, já foi cadastrada para este fornecedor.</p>}
            {avisoNota?.erro && <p className="col-span-full text-sm">A verificação de duplicidade será feita ao registrar.</p>}
          </section>
          <section className="space-y-4">
          <div className="entrada-painel bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-800 rounded-xl p-5 shadow-sm space-y-4">
            <h3 className="text-sm font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider flex items-center gap-1.5 border-b pb-2">
              <ListPlus className="w-4 h-4 text-[#84A59D]" />
              Adicionar Produtos da Entrada
            </h3>

            <div className="grid grid-cols-2 lg:grid-cols-12 gap-3 items-end">
              <div className="col-span-2 lg:col-span-4">
                <Label className="text-xs font-semibold text-zinc-650 dark:text-zinc-400">Produto *</Label>
                <div className="mt-1">
                  <SearchableSelect contentClassName="entrada-busca"
                    triggerRef={produtoRef}
                    wrapSelectedLabel
                    wrapOptionLabels
                    options={produtoOptions}
                    value={selectedProdutoId}
                    onValueChange={setSelectedProdutoId}
                    placeholder="Selecione o Produto..."
                    searchPlaceholder="Buscar produto..."
                    emptyText="Nenhum produto encontrado."
                  />
                </div>
              </div>

              <div className="lg:col-span-2">
                <Label className="text-xs font-semibold text-zinc-650 dark:text-zinc-400">Qtd *</Label>
                <Input
                  type="number" inputMode="decimal"
                  step="0.001"
                  value={itemQuantidade}
                  onChange={(e) => setItemQuantidade(e.target.value)}
                  placeholder="1"
                  className="mt-1 font-mono"
                />
              </div>

              <div className="lg:col-span-2">
                <Label className="text-xs font-semibold text-zinc-650 dark:text-zinc-400">Custo *</Label>
                <Input
                  type="number" inputMode="decimal"
                  step="0.01"
                  value={itemValorCusto}
                  onChange={(e) => setItemValorCusto(e.target.value)}
                  placeholder="0,00"
                  className="mt-1 font-mono"
                />
              </div>

              <div className="lg:col-span-2">
                <Label className="text-xs font-semibold text-zinc-650 dark:text-zinc-400">Subtotal</Label>
                <div className="min-h-11 lg:min-h-10 break-all border border-zinc-300 dark:border-zinc-800 rounded-lg bg-zinc-50/50 dark:bg-zinc-950/20 px-3 flex items-center justify-end font-mono text-sm font-semibold tracking-tight text-zinc-700 dark:text-zinc-300 mt-1">
                  {fmtBRL(novoItem?.subtotal)}
                </div>
              </div>

              <div className="lg:col-span-2">
                <Button
                  disabled={!!edicao}
                  onClick={handleAddProduto}
                  type="button"
                  className="w-full min-h-11 lg:min-h-10 px-2 bg-[#466b62] hover:bg-[#36544c] text-white flex items-center justify-center gap-1.5 font-bold shadow-xs rounded-lg"
                >
                  <Plus className="w-4 h-4" /> Adicionar
                </Button>
              </div>
            </div>
            {(selectedProdutoId || itemQuantidade || itemValorCusto) && <div className="flex flex-wrap items-center justify-between gap-2">
              <ComparacaoCusto key={selectedProdutoId} produtoId={selectedProdutoId} custo={itemValorCusto}
                anterior={itens.findLast(i => i.produto_id === selectedProdutoId)?.valor_custo} />
              <Button variant="ghost" size="sm" onClick={() => {
                setSelectedProdutoId(""); setItemQuantidade(""); setItemValorCusto("");
              }}>Limpar item</Button>
            </div>}
          </div>

          {/* Table list of Items added */}
          <div className="bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-800 rounded-xl shadow-sm overflow-hidden flex flex-col">
            <div className="px-3 py-2 md:px-5 md:py-4 border-b border-zinc-150 dark:border-zinc-850 bg-zinc-50/30 dark:bg-zinc-900/10 flex items-center justify-between shrink-0">
              <h3 className="font-semibold text-zinc-800 dark:text-zinc-200 text-sm">Itens da Entrada ({itens.length})</h3>
              <Button
                variant="outline"
                onClick={() => setConfirmarLimpeza(true)}
                className="min-h-11 md:hidden border-zinc-300 hover:bg-zinc-100 dark:border-zinc-800 dark:hover:bg-zinc-900"
              >
                Limpar Tudo
              </Button>
              <div className="hidden md:block text-right">
                <span className="text-xs text-zinc-450 dark:text-zinc-500 mr-2 uppercase tracking-wider font-bold">Total da Entrada</span>
                <span className="font-display text-lg font-black text-[#3A4F4A] dark:text-[#EAF0EE]">{fmtBRL(valorTotalNota)}</span>
              </div>
            </div>

            <div className="flex-1 lg:overflow-x-auto lg:min-h-60 lg:max-h-96">
              <Table className="entrada-itens">
                <TableHeader className="bg-zinc-50/50 dark:bg-zinc-950/25">
                  <TableRow>
                    <TableHead className="font-semibold text-zinc-600 dark:text-zinc-400">Produto</TableHead>
                    <TableHead className="text-right font-semibold text-zinc-600 dark:text-zinc-400">Qtd. Adicionada</TableHead>
                    <TableHead className="text-right font-semibold text-zinc-600 dark:text-zinc-400">Valor de Custo</TableHead>
                    <TableHead className="text-right font-semibold text-zinc-600 dark:text-zinc-400">Subtotal</TableHead>
                    <TableHead className="w-10"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {itens.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center py-12 text-zinc-400 dark:text-zinc-500 text-sm">
                        <Package className="w-8 h-8 mx-auto mb-2 opacity-30" />
                        Nenhum produto adicionado. Use os campos acima para incluir os itens da nota fiscal.
                      </TableCell>
                    </TableRow>
                  ) : (
                    itens.map((item, index) => {
                      const editando = edicao?.index === index;
                      return (
                        <TableRow key={index} onKeyDown={e => {
                          if (!editando) return;
                          if (e.key === "Escape") setEdicao(null);
                          if (e.key === "Enter" && e.target.tagName === "INPUT") confirmarEdicao();
                        }}>
                          <TableCell className="font-medium">
                            {item.produto_nome}
                            {editando && <ComparacaoCusto produtoId={item.produto_id} custo={edicao.custo}
                              anterior={itens.slice(0, index).findLast(i => i.produto_id === item.produto_id)?.valor_custo} />}
                          </TableCell>
                          <TableCell data-label="Quantidade" className="text-right font-mono">
                            {editando ? <Input autoFocus aria-label="Editar quantidade" className="ml-auto w-28" type="number" inputMode="decimal" min="0.001" step="0.001"
                              value={edicao.quantidade} onChange={e => setEdicao({ ...edicao, quantidade: e.target.value })} />
                              : `${item.quantidade} ${item.unidade_medida}`}
                          </TableCell>
                          <TableCell data-label="Custo unitário" className="text-right font-mono">
                            {editando ? <Input aria-label="Editar custo" className="ml-auto w-28" type="number" inputMode="decimal" min="0" step="0.01"
                              value={edicao.custo} onChange={e => setEdicao({ ...edicao, custo: e.target.value })} />
                              : fmtBRL(item.valor_custo)}
                          </TableCell>
                          <TableCell data-label="Subtotal" className="text-right font-mono font-bold">
                            {editando && !editado ? "—" : fmtBRL(editando ? editado.subtotal : item.subtotal)}
                          </TableCell>
                          <TableCell className="text-center whitespace-nowrap">
                            {editando ? <>
                              <Button variant="ghost" size="icon" aria-label="Confirmar edição" onClick={confirmarEdicao}><Check className="text-emerald-600" /></Button>
                              <Button variant="ghost" size="icon" aria-label="Cancelar edição" onClick={() => setEdicao(null)}><X /></Button>
                            </> : <>
                              <Button variant="ghost" size="icon" disabled={!!edicao} aria-label={`Editar ${item.produto_nome}`}
                                onClick={() => setEdicao({ index, quantidade: String(item.quantidade), custo: String(item.valor_custo) })}><Pencil /></Button>
                              <Button variant="ghost" size="icon" disabled={!!edicao} aria-label={`Remover ${item.produto_nome}`}
                                onClick={() => handleRemoveItem(index)}><Trash2 className="text-rose-500" /></Button>
                            </>}
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
          </section>
          <section className="space-y-3">
            <h3 className="font-semibold flex items-center gap-2"><DollarSign size={18} /> Financeiro</h3>
            <div className="p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/40 space-y-3">
              <div className="flex items-center justify-between min-h-11 md:min-h-0">
                <label htmlFor="gerar-financeiro" className="text-xs font-bold text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5">
                  <DollarSign className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  Gerar no Contas a Pagar
                </label>
                <input
                  id="gerar-financeiro" type="checkbox" aria-label="Gerar no Contas a Pagar"
                  checked={gerarFinanceiro}
                  onChange={(e) => setGerarFinanceiro(e.target.checked)}
                  disabled={["bonificacao", "garantia", "troca", "transferencia"].includes(naturezaOperacao)}
                  className="w-6 h-6 md:w-4 md:h-4 text-emerald-600 rounded border-zinc-300 focus:ring-emerald-500 cursor-pointer"
                />
              </div>

              {gerarFinanceiro && naturezaOperacao === "compra_prazo" && (
                <div className="space-y-3 pt-2 border-t border-zinc-200 dark:border-zinc-800 animate-in fade-in duration-200">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <Label className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-400">Parcelas</Label>
                      <Select value={String(qtdParcelas)} onValueChange={setQtdParcelas}>
                        <SelectTrigger className="h-9 text-xs mt-1">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                          <SelectItem value="1">1x</SelectItem>
                          <SelectItem value="2">2x</SelectItem>
                          <SelectItem value="3">3x</SelectItem>
                          <SelectItem value="4">4x</SelectItem>
                          <SelectItem value="5">5x</SelectItem>
                          <SelectItem value="6">6x</SelectItem>
                          <SelectItem value="10">10x</SelectItem>
                          <SelectItem value="12">12x</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div>
                      <Label className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-400">Venc. 1ª Parcela</Label>
                      <Input
                        type="date"
                        value={vencimentoPrimeiraParcela}
                        onChange={(e) => setVencimentoPrimeiraParcela(e.target.value)}
                        className="h-9 text-xs mt-1"
                      />
                    </div>
                  </div>

                  <div>
                    <Label className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-400">Categoria Financeira</Label>
                    <Input
                      value={categoriaDespesa}
                      onChange={(e) => setCategoriaDespesa(e.target.value)}
                      placeholder="Ex: Suprimentos"
                      className="h-9 text-xs mt-1"
                    />
                  </div>

                  {valorTotalNota > 0 && (
                    <div className="bg-emerald-50/50 dark:bg-emerald-950/20 p-2.5 rounded-lg border border-emerald-200 dark:border-emerald-900/50 text-[11px] text-emerald-800 dark:text-emerald-300">
                      <span className="font-bold">Previsão: </span>
                      {previsao(valorTotalNota, Number(qtdParcelas))}
                    </div>
                  )}
                </div>
              )}

              {gerarFinanceiro && naturezaOperacao === "compra_vista" && (
                <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 space-y-2 animate-in fade-in duration-200">
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
                    {valorTotalNota > 0 ? "Será gerada uma despesa paga na data da entrada." : "Uma entrada com valor zero não gera despesa."}
                  </p>
                  <div>
                    <Label className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-400">Categoria Financeira</Label>
                    <Input
                      value={categoriaDespesa}
                      onChange={(e) => setCategoriaDespesa(e.target.value)}
                      placeholder="Ex: Suprimentos"
                      className="h-9 text-xs mt-1"
                    />
                  </div>
                </div>
              )}

              {!gerarFinanceiro && (
                <p className="text-[11px] text-amber-700 dark:text-amber-400 font-medium pt-1">
                  ⓘ Entrada sem custo financeiro. Apenas o saldo em estoque e custo serão atualizados.
                </p>
              )}
            </div>
          </section>
          <div className="entrada-rodape sticky bottom-0 z-10 bg-white dark:bg-zinc-900 border rounded-xl p-3 flex flex-wrap items-center justify-end gap-3 shadow-sm">
            <strong className="mr-auto"><span className="block text-xs font-medium md:inline md:text-base md:font-bold">Total da entrada </span>{fmtBRL(valorTotalNota)}</strong>
            {edicao && <span className="text-xs max-w-28 md:max-w-none">Confirme ou cancele a edição.</span>}
              <Button
                variant="outline"
                onClick={() => setConfirmarLimpeza(true)}
                className="hidden md:inline-flex border-zinc-300 hover:bg-zinc-100 dark:border-zinc-800 dark:hover:bg-zinc-900"
              >
                Limpar Tudo
              </Button>

              <Button
                onClick={handleSaveEntrada}
                disabled={loading || !!edicao || duplicada || itens.length === 0}
                className={`bg-[#3A4F4A] hover:bg-[#2b3a37] text-white font-bold px-6 shadow-sm rounded-lg items-center gap-1.5 ${edicao ? "hidden md:flex" : "flex"}`}
              >
                {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />}
                Registrar Entrada
              </Button>
          </div>
      </fieldset>
      <Dialog open={confirmarLimpeza} onOpenChange={setConfirmarLimpeza}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Limpar toda a entrada?</DialogTitle>
            <DialogDescription>Os dados da nota, os produtos e as condições de pagamento preenchidos serão descartados.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmarLimpeza(false)}>Cancelar</Button>
            <Button variant="destructive" onClick={resetAll}>Sim, limpar tudo</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
