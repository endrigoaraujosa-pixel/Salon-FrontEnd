import React, { useEffect, useState, useCallback, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import http from "../api";
import { Button } from "../components/ui/button";
import { Card } from "../components/ui/card";
import { Label } from "../components/ui/label";
import { Input } from "../components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "../components/ui/alert-dialog";
import { Textarea } from "../components/ui/textarea";
import {
  ArrowLeft, Send, Clock, Users, CheckCircle2, AlertCircle,
  XCircle, Calendar, MessageSquare, Pause, Play, Pencil, ChevronLeft, ChevronRight, Loader2,
  RefreshCw, Eye, X, Radio, BanIcon, Megaphone, Info, Image, Timer, Zap, Shield, Plus, ListFilter
} from "lucide-react";
import { toast } from "sonner";

// ─── Formatação de data/hora ────────────────────────────────────────────────────

function formatDateTimeBR(isoStr, forInput = false) {
  if (!isoStr) return forInput ? "" : "—";
  try {
    const d = new Date(isoStr);
    const formatter = new Intl.DateTimeFormat("pt-BR", {
      timeZone: "America/Recife",
      day: "2-digit", month: "2-digit", year: "numeric",
      hour: "2-digit", minute: "2-digit", hourCycle: "h23"
    });
    if (!forInput) return formatter.format(d);
    const partes = Object.fromEntries(formatter.formatToParts(d).map(({ type, value }) => [type, value]));
    return partes.year + "-" + partes.month + "-" + partes.day + "T" + partes.hour + ":" + partes.minute;
  } catch { return "—"; }
}

function formatarHorarioAgendado(valor) {
  const [data, hora] = valor.split("T");
  return data.split("-").reverse().join("/") + ", " + hora;
}

// ─── Badge de status ──────────────────────────────────────────────────────────

function StatusBadge({ status }) {
  const map = {
    agendada:  { label: "Agendada",  color: "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300", icon: <Clock className="w-3 h-3" /> },
    enviando:  { label: "Em andamento",  color: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300", icon: <Loader2 className="w-3 h-3 animate-spin" /> },
    enviada:   { label: "Concluída",   color: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300", icon: <CheckCircle2 className="w-3 h-3" /> },
    parcial:   { label: "Concluída com falhas",   color: "bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300", icon: <AlertCircle className="w-3 h-3" /> },
    cancelada: { label: "Cancelada", color: "bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400", icon: <BanIcon className="w-3 h-3" /> },
    pausada:   { label: "Pausada", color: "bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300", icon: <Pause className="w-3 h-3" /> },
    falhou:    { label: "Falhou",    color: "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300", icon: <XCircle className="w-3 h-3" /> },
  };
  const s = map[status] || { label: status, color: "" };
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${s.color}`}>
      {s.icon} {s.label}
    </span>
  );
}

// ─── Modal de detalhes de campanha ──────────────────────────────────────────────

const STATUS_ENVIO = {
  pendente: { label: "Pendente", icon: Clock, className: "bg-amber-50 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200" },
  processando: { label: "Em processamento", icon: Loader2, className: "bg-blue-50 text-blue-800 dark:bg-blue-950/60 dark:text-blue-200" },
  enviado: { label: "Enviado", icon: CheckCircle2, className: "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200" },
  falhou: { label: "Falhou", icon: XCircle, className: "bg-red-50 text-red-800 dark:bg-red-950/60 dark:text-red-200" },
  cancelado: { label: "Cancelado", icon: BanIcon, className: "bg-muted text-muted-foreground" }
};

function statusEnvio(envio, campanha) {
  return campanha.status === "cancelada" && envio.status === "pendente" ? "cancelado" : envio.status;
}

function CampanhaDetalheModal({ campanha, onClose }) {
  const [detalhe, setDetalhe] = useState(null);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState(false);
  const [atualizacao, setAtualizacao] = useState(0);
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState("");
  const [limite, setLimite] = useState(30);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setErro(false);
    http.get("/whatsapp/campanhas/" + campanha.id, { signal: controller.signal })
      .then(res => { if (!controller.signal.aborted) setDetalhe(res.data); })
      .catch(() => { if (!controller.signal.aborted) setErro(true); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [campanha.id, atualizacao]);

  const atual = detalhe?.campanha || campanha;
  const total = atual.total_clientes ?? 0;
  const enviados = atual.enviados ?? 0;
  const falhas = atual.falhas ?? 0;
  const processados = enviados + falhas;
  const termo = busca.trim().toLocaleLowerCase("pt-BR");
  const digitos = termo.replace(/\D/g, "");
  const buscarTelefone = digitos && !/[^\d()+\s-]/.test(termo);
  const envios = (detalhe?.envios || []).filter(envio =>
    (!filtro || statusEnvio(envio, atual) === filtro) &&
    (!termo || (envio.cliente_nome || "").toLocaleLowerCase("pt-BR").includes(termo) ||
      (buscarTelefone && envio.telefone.replace(/\D/g, "").includes(digitos)))
  );
  const estatisticas = [
    { label: "Destinatários", valor: total, icon: Users, estilo: "text-zinc-700 dark:text-zinc-300" },
    { label: "Enviados", valor: enviados, icon: CheckCircle2, estilo: "text-emerald-700 dark:text-emerald-300" },
    { label: "Falhas", valor: falhas, icon: XCircle, estilo: "text-red-700 dark:text-red-300" }
  ];

  return (
    <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
      <DialogContent className="flex h-[94dvh] max-h-[94dvh] w-[calc(100%-1rem)] max-w-6xl flex-col gap-0 overflow-hidden rounded-2xl p-0 sm:h-[min(48rem,92dvh)] sm:w-[calc(100%-3rem)]">
        <DialogHeader className="shrink-0 items-start gap-2 border-b bg-emerald-50/60 p-4 pr-12 text-left sm:px-7 sm:py-5 dark:bg-emerald-950/30">
          <div className="flex w-full flex-wrap items-center gap-x-3 gap-y-2">
            <DialogTitle className="min-w-0 break-words text-xl font-bold tracking-tight sm:text-2xl">{atual.titulo}</DialogTitle>
            <StatusBadge status={atual.status} />
          </div>
          <DialogDescription>
            Criada em {formatDateTimeBR(atual.criado_em)}{atual.criado_por && " por " + atual.criado_por}
            {atual.status === "agendada" && atual.agendado_para && (
              <span className="mt-1 block font-medium text-foreground">Agendada para {formatDateTimeBR(atual.agendado_para)}</span>
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto bg-zinc-50/70 px-4 py-4 sm:px-7 sm:py-6 dark:bg-zinc-950/40">
          {erro && <p role="alert" className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950/50 dark:text-red-200">Erro ao carregar detalhes da campanha.</p>}
          {loading && !detalhe ? (
            <div role="status" className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
              <Loader2 className="size-5 animate-spin" /> Carregando detalhes…
            </div>
          ) : detalhe && (
            <>
              <section aria-label="Progresso da campanha" className="mb-5">
                <div className="grid grid-cols-3 gap-2 sm:gap-3">
                  {estatisticas.map(({ label, valor, icon: Icon, estilo }) => (
                    <div key={label} className="min-w-0 rounded-xl border bg-background p-2.5 sm:p-4">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <Icon aria-hidden="true" className={"size-4 sm:size-5 " + estilo} />
                        <span className={"text-xl font-bold tabular-nums sm:text-2xl " + estilo}>{valor}</span>
                      </div>
                      <div className="mt-1 break-words text-xs text-muted-foreground sm:text-sm">{label}</div>
                    </div>
                  ))}
                </div>
                {total > 0 && (
                  <div className="mt-3 space-y-1.5">
                    <p className="text-xs font-medium text-muted-foreground">{processados} de {total} processados</p>
                    <div role="progressbar" aria-label="Envios processados" aria-valuemin={0} aria-valuemax={total}
                      aria-valuenow={Math.min(processados, total)} className="flex h-2 overflow-hidden rounded-full bg-muted">
                      <div className="bg-emerald-600 dark:bg-emerald-400" style={{ width: (enviados / total) * 100 + "%" }} />
                      <div className="bg-red-500" style={{ width: (falhas / total) * 100 + "%" }} />
                    </div>
                  </div>
                )}
              </section>

              <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
                <section className="min-w-0 rounded-xl border bg-background p-4 sm:p-5">
                  <h3 className="mb-3 flex items-center gap-2 text-base font-semibold"><MessageSquare className="size-4 text-emerald-700 dark:text-emerald-300" /> Mensagem da campanha</h3>
                  {atual.midia_base64 && (
                    <figure className="mb-3 overflow-hidden rounded-lg border bg-muted/40">
                      <img src={atual.midia_base64} alt="Anexo da campanha" className="max-h-64 w-full object-contain" />
                      {atual.midia_nome && <figcaption className="break-words border-t px-3 py-2 text-xs text-muted-foreground">{atual.midia_nome}</figcaption>}
                    </figure>
                  )}
                  <p className="min-h-20 whitespace-pre-wrap break-words rounded-lg bg-muted/60 px-3 py-3 text-sm leading-relaxed">{atual.mensagem}</p>
                </section>

                <section className="min-w-0 rounded-xl border bg-background">
                  <div className="space-y-3 border-b p-4 sm:p-5">
                    <h3 className="flex items-center gap-2 text-base font-semibold"><Users className="size-4 text-emerald-700 dark:text-emerald-300" /> Envios por cliente</h3>
                    <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
                      <Input aria-label="Buscar por nome ou telefone" placeholder="Buscar por nome ou telefone"
                        value={busca} onChange={e => { setBusca(e.target.value); setLimite(30); }} />
                      <select aria-label="Filtrar envios por status" value={filtro}
                        onChange={e => { setFiltro(e.target.value); setLimite(30); }}
                        className="h-9 min-w-0 rounded-md border border-input bg-background px-2 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
                        <option value="">Todos os status</option>
                        {Object.entries(STATUS_ENVIO).filter(([status]) => status !== "cancelado" || atual.status === "cancelada")
                          .map(([status, { label }]) => <option key={status} value={status}>{label}</option>)}
                      </select>
                    </div>
                  </div>
                  {envios.length === 0 ? (
                    <p className="px-4 py-6 text-center text-sm text-muted-foreground">{busca || filtro ? "Nenhum envio corresponde à busca." : "Nenhum envio registrado."}</p>
                  ) : (
                    <ul className="divide-y">
                      {envios.slice(0, limite).map(envio => {
                        const { label, icon: Icon, className } = STATUS_ENVIO[statusEnvio(envio, atual)] || STATUS_ENVIO.pendente;
                        return (
                          <li key={envio.id} className="flex flex-wrap items-start justify-between gap-2 px-4 py-3 sm:px-5">
                            <div className="min-w-0 flex-1">
                              <p className="break-words text-sm font-semibold">{envio.cliente_nome || "Cliente"}</p>
                              <p className="mt-0.5 text-xs text-muted-foreground">{envio.telefone}</p>
                              {envio.erro && <p className="mt-1 break-words text-xs text-red-700 dark:text-red-300">{envio.erro}</p>}
                              {envio.mensagem_enviada && (
                                <details className="mt-1.5 text-xs text-muted-foreground">
                                  <summary className="cursor-pointer font-medium text-foreground">Ver mensagem da tentativa</summary>
                                  <p className="mt-1 whitespace-pre-wrap break-words">{envio.mensagem_enviada}</p>
                                </details>
                              )}
                            </div>
                            <span className={"inline-flex max-w-full items-center gap-1.5 rounded-full px-2 py-1 text-xs font-medium " + className}>
                              <Icon aria-hidden="true" className="size-3 shrink-0" /> {label}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                  {envios.length > limite && (
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-3 text-xs text-muted-foreground sm:px-5">
                      <span>{limite} de {envios.length} exibidos</span>
                      <Button variant="outline" size="sm" onClick={() => setLimite(n => n + 30)}>Mostrar mais</Button>
                    </div>
                  )}
                </section>
              </div>
            </>
          )}
        </div>
        <div className="flex shrink-0 flex-wrap justify-end gap-2 border-t bg-background px-4 py-3 sm:px-7">
          <Button variant="outline" disabled={loading} onClick={() => setAtualizacao(n => n + 1)}><RefreshCw /> Atualizar</Button>
          <Button onClick={onClose}>Fechar</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ─── Componente Principal ─────────────────────────────────────────────────────

function CampoMensagemCampanha({ id, value, onChange, ...props }) {
  const campo = useRef(null);
  const variavel = "{nome}";

  function inserirNome() {
    const { selectionStart, selectionEnd } = campo.current;
    const cursor = selectionStart + variavel.length;
    onChange(value.slice(0, selectionStart) + variavel + value.slice(selectionEnd));
    requestAnimationFrame(() => {
      campo.current?.focus();
      campo.current?.setSelectionRange(cursor, cursor);
    });
  }

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>Mensagem</Label>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 dark:border-emerald-800 dark:bg-emerald-950/40">
        <Button type="button" size="sm" onClick={inserirNome} className="h-9 bg-emerald-700 text-white hover:bg-emerald-800">
          <Plus aria-hidden="true" /> Inserir <code className="font-mono font-bold">{variavel}</code>
        </Button>
        <p id={id + "-personalizacao"} className="text-sm text-emerald-900 dark:text-emerald-200">
          Cada cliente verá o próprio nome na mensagem.
        </p>
      </div>
      <Textarea
        {...props}
        ref={campo}
        id={id}
        aria-describedby={id + "-personalizacao"}
        value={value}
        onChange={e => onChange(e.target.value)}
      />
    </div>
  );
}

function DestinatariosEdicao({ envios, clientes, alteracoes, onChange, disabled }) {
  const [busca, setBusca] = useState("");
  const [limite, setLimite] = useState(30);
  const pendentes = envios.filter(envio => envio.status === "pendente");
  const selecionados = pendentes.length - alteracoes.remover.length + alteracoes.adicionar.length;
  const opcoes = [
    ...pendentes.map(envio => ({ id: envio.id, nome: envio.cliente_nome, telefone: envio.telefone, pendente: true })),
    ...[...clientes].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
  ];
  const termo = busca.trim().toLocaleLowerCase("pt-BR");
  const filtradas = opcoes.filter(cliente =>
    cliente.nome?.toLocaleLowerCase("pt-BR").includes(termo) || cliente.telefone.includes(termo)
  );

  function alternar(cliente) {
    const acao = cliente.pendente ? "remover" : "adicionar";
    onChange(atual => ({
      ...atual,
      [acao]: atual[acao].includes(cliente.id)
        ? atual[acao].filter(id => id !== cliente.id)
        : [...atual[acao], cliente.id]
    }));
  }

  return (
    <fieldset disabled={disabled} className="space-y-2 rounded-xl border p-3">
      <legend className="px-1 text-sm font-semibold">Destinatários da campanha</legend>
      <div className="flex flex-wrap justify-between gap-1 text-sm text-muted-foreground">
        <span>{selecionados} para enviar</span>
        {envios.length > pendentes.length && <span>{envios.length - pendentes.length} já iniciados ou processados</span>}
      </div>
      <Input
        aria-label="Buscar destinatários por nome ou telefone"
        placeholder="Buscar por nome ou telefone"
        value={busca}
        onChange={e => { setBusca(e.target.value); setLimite(30); }}
      />
      <div className="max-h-48 divide-y overflow-y-auto rounded-lg border">
        {filtradas.slice(0, limite).map(cliente => (
          <label key={(cliente.pendente ? "envio-" : "cliente-") + cliente.id}
            className="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-muted">
            <input
              type="checkbox"
              className="accent-emerald-600"
              checked={cliente.pendente ? !alteracoes.remover.includes(cliente.id) : alteracoes.adicionar.includes(cliente.id)}
              onChange={() => alternar(cliente)}
            />
            <span className="min-w-0 flex-1">
              <span className="block break-words text-sm font-medium">{cliente.nome || "Cliente"}</span>
              <span className="block text-xs text-muted-foreground">{cliente.telefone}</span>
            </span>
          </label>
        ))}
        {!filtradas.length && <p className="p-3 text-sm text-muted-foreground">Nenhuma cliente encontrada.</p>}
        {filtradas.length > limite && (
          <Button type="button" variant="ghost" className="w-full" onClick={() => setLimite(n => n + 30)}>Mostrar mais clientes</Button>
        )}
      </div>
    </fieldset>
  );
}

function EditarCampanhaDialog({ campanha, envios, clientes, onClose, onSaved }) {
  const [titulo, setTitulo] = useState(campanha.titulo);
  const [mensagem, setMensagem] = useState(campanha.mensagem);
  const [agendamento, setAgendamento] = useState(() => formatDateTimeBR(campanha.agendado_para, true));
  const [midia, setMidia] = useState({
    midia_base64: campanha.midia_base64,
    midia_nome: campanha.midia_nome,
    midia_tipo: campanha.midia_tipo
  });
  const [lendo, setLendo] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [destinatarios, setDestinatarios] = useState({ adicionar: [], remover: [] });
  const podeReagendar = campanha.status === "agendada" || new Date(campanha.agendado_para) > new Date();

  async function salvar(event) {
    event.preventDefault();
    if (salvando || lendo) return;
    setSalvando(true);
    try {
      const { data } = await http.patch('/whatsapp/campanhas/' + campanha.id, {
        titulo,
        mensagem,
        ...((destinatarios.adicionar.length > 0 || destinatarios.remover.length > 0) && { destinatarios }),
        ...(midia.midia_base64 !== campanha.midia_base64 && midia),
        ...(podeReagendar && agendamento !== formatDateTimeBR(campanha.agendado_para, true)
          && { agendado_para: agendamento })
      });
      onSaved(data);
    } catch (error) {
      toast.error(error.response?.data?.detail || "Erro ao salvar a campanha");
    } finally {
      setSalvando(false);
    }
  }

  function trocarImagem(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !validarImagem(file)) return;
    const reader = new FileReader();
    setLendo(true);
    reader.onload = () => setMidia({
      midia_base64: reader.result,
      midia_nome: file.name,
      midia_tipo: file.type
    });
    reader.onerror = () => toast.error("Erro ao ler a imagem.");
    reader.onloadend = () => setLendo(false);
    reader.readAsDataURL(file);
  }

  return (
    <Dialog open onOpenChange={open => { if (!open && !salvando) onClose(); }}>
      <DialogContent className="w-[calc(100%-1rem)] max-w-3xl max-h-[94dvh] overflow-y-auto rounded-xl p-4 sm:w-[calc(100%-3rem)] sm:p-6">
        <DialogHeader className="pr-6 text-left">
          <DialogTitle>Editar campanha</DialogTitle>
          <DialogDescription>O conteúdo atualizado será usado nos envios pendentes.</DialogDescription>
        </DialogHeader>
        <form onSubmit={salvar} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="editar-campanha-titulo">Título interno</Label>
            <Input id="editar-campanha-titulo" value={titulo} maxLength={255} onChange={e => setTitulo(e.target.value)} />
          </div>
          <DestinatariosEdicao envios={envios} clientes={clientes} alteracoes={destinatarios} onChange={setDestinatarios} disabled={salvando} />
          <CampoMensagemCampanha id="editar-campanha-mensagem" rows={8} required value={mensagem} onChange={setMensagem} />
          {podeReagendar && (
            <div className="space-y-1.5">
              <Label htmlFor="editar-campanha-agendamento">Data e hora (Recife)</Label>
              <Input id="editar-campanha-agendamento" type="datetime-local" required value={agendamento} onChange={e => setAgendamento(e.target.value)} />
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="editar-campanha-imagem">Imagem</Label>
            {midia.midia_base64 && (
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-sm">{midia.midia_nome || "Imagem anexada"}</span>
                <Button type="button" variant="ghost" size="sm" disabled={lendo} onClick={() => setMidia({ midia_base64: null })}>Remover</Button>
              </div>
            )}
            <Input id="editar-campanha-imagem" type="file" accept="image/*" disabled={lendo} onChange={trocarImagem} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={salvando} onClick={onClose}>Fechar</Button>
            <Button type="submit" className="bg-emerald-600 text-white hover:bg-emerald-700" disabled={salvando || lendo || !mensagem.trim()}>
              {salvando ? "Salvando…" : "Salvar alterações"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function validarImagem(file) {
  if (!file.type.startsWith("image/")) {
    toast.error("Por favor, selecione uma imagem.");
    return false;
  }
  if (file.size > 5 * 1024 * 1024) {
    toast.error("A imagem deve ter no máximo 5MB.");
    return false;
  }
  return true;
}

export default function WhatsappMassMessage() {
  const navigate = useNavigate();
  const location = useLocation();

  // Form
  const [titulo, setTitulo] = useState("Mensagem em Massa");
  const [mensagem, setMensagem] = useState("");
  const [modoEnvio, setModoEnvio] = useState("agora"); // "agora" | "agendado"
  const [dataAgendamento, setDataAgendamento] = useState(() => {
    const d = new Date();
    d.setMinutes(d.getMinutes() + 30);
    return formatDateTimeBR(d, true);
  });

  // Mídia
  const [midiaFile, setMidiaFile] = useState(null);
  const [midiaBase64, setMidiaBase64] = useState(null);

  // Clientes
  const [clientes, setClientes] = useState([]);
  const [loadingClientes, setLoadingClientes] = useState(true);
  const [filtroCliente, setFiltroCliente] = useState("");
  const [selectedIds, setSelectedIds] = useState([]);
  const [clientPage, setClientPage] = useState(1);
  const [filtroAtendimento, setFiltroAtendimento] = useState("");
  const filtrarPeriodo = Boolean(filtroAtendimento);
  const [dataInicial, setDataInicial] = useState("");
  const [dataFinal, setDataFinal] = useState("");
  const periodoValido = Boolean(dataInicial && dataFinal && dataInicial <= dataFinal);
  const CLIENTS_PER_PAGE = 100;

  // Campanhas
  const [campanhas, setCampanhas] = useState([]);
  const [loadingCampanhas, setLoadingCampanhas] = useState(true);
  const [aba, setAba] = useState("campanhas");
  const [filtroStatus, setFiltroStatus] = useState("");
  const [paginaCampanhas, setPaginaCampanhas] = useState(1);
  const [paginasCampanhas, setPaginasCampanhas] = useState(0);
  const [erroCampanhas, setErroCampanhas] = useState(false);
  const [acaoCampanha, setAcaoCampanha] = useState(null);
  const [campanhaEdicao, setCampanhaEdicao] = useState(null);
  const [campanhaParaCancelar, setCampanhaParaCancelar] = useState(null);
  const buscaCampanhas = useRef(0);
  const [sending, setSending] = useState(false);

  // Modal
  const [campanhaDetalhe, setCampanhaDetalhe] = useState(null);

  // Modal confirmação
  const [confirmando, setConfirmando] = useState(false);

  // Configuração do envio inteligente
  const [intervaloMin, setIntervaloMin] = useState(3);
  const [intervaloMax, setIntervaloMax] = useState(8);
  const [salvandoIntervalo, setSalvandoIntervalo] = useState(false);

  // ── Carregar clientes ──────────────────────────────────────────────────────
  useEffect(() => {
    if (filtrarPeriodo && !periodoValido) return;

    const controller = new AbortController();
    const requisicao = filtrarPeriodo
      ? http.get("/whatsapp/campanhas/destinatarios-periodo", {
        params: { filtro: filtroAtendimento, data_inicial: dataInicial, data_final: dataFinal },
        signal: controller.signal
      })
      : http.get("/whatsapp/campanhas/destinatarios", { signal: controller.signal });

    requisicao.then(res => {
      if (controller.signal.aborted) return;
      const lista = (res.data?.data || res.data || []).filter(c => c.telefone && c.telefone.trim() !== "");
      setClientes(lista);
      setSelectedIds(lista.map(c => c.id));
    }).catch(error => {
      if (!controller.signal.aborted) toast.error(error.response?.data?.detail || "Erro ao carregar clientes");
    }).finally(() => {
      if (!controller.signal.aborted) setLoadingClientes(false);
    });

    return () => controller.abort();
  }, [filtroAtendimento, filtrarPeriodo, dataInicial, dataFinal, periodoValido]);

  const limparDestinatarios = (carregar) => {
    setClientes([]);
    setSelectedIds([]);
    setClientPage(1);
    setLoadingClientes(carregar);
    setConfirmando(false);
  };

  // ── Carregar campanhas ─────────────────────────────────────────────────────
  const loadCampanhas = useCallback(async (silencioso = false) => {
    const busca = ++buscaCampanhas.current;
    if (!silencioso) setLoadingCampanhas(true);
    try {
      const { data } = await http.get("/whatsapp/campanhas", {
        params: { resumo: "1", page: paginaCampanhas, status: filtroStatus || undefined }
      });
      if (busca !== buscaCampanhas.current) return;
      setCampanhas(data.data);
      setPaginasCampanhas(data.pages);
      setErroCampanhas(false);
      if (paginaCampanhas > Math.max(1, data.pages)) setPaginaCampanhas(Math.max(1, data.pages));
    } catch {
      if (busca === buscaCampanhas.current) setErroCampanhas(true);
    } finally {
      if (busca === buscaCampanhas.current) setLoadingCampanhas(false);
    }
  }, [paginaCampanhas, filtroStatus]);

  // ── Carregar configuração do intervalo inteligente ────────────────────────
  const loadConfig = useCallback(async () => {
    try {
      const res = await http.get("/configuracoes/whatsapp");
      const cfg = res.data;
      if (cfg.massa_intervalo_min != null) setIntervaloMin(cfg.massa_intervalo_min);
      if (cfg.massa_intervalo_max != null) setIntervaloMax(cfg.massa_intervalo_max);
    } catch {
      // Usa valores padrão se não conseguir carregar
    }
  }, []);

  const salvarIntervalo = useCallback(async (min, max) => {
    setSalvandoIntervalo(true);
    try {
      await http.post("/configuracoes/whatsapp", {
        massa_intervalo_min: min,
        massa_intervalo_max: max
      });
      toast.success("Intervalo de envio atualizado!");
    } catch {
      toast.error("Erro ao salvar intervalo.");
    } finally {
      setSalvandoIntervalo(false);
    }
  }, []);

  useEffect(() => {
    loadConfig();
  }, [loadConfig]);

  useEffect(() => {
    if (aba !== "campanhas") return;
    loadCampanhas();
    const timer = setInterval(() => loadCampanhas(true), 5000);
    return () => {
      clearInterval(timer);
      buscaCampanhas.current++;
    };
  }, [aba, loadCampanhas]);

  // ── Mídia ────────────────────────────────────────────────────────────────
  const handleMediaUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file || !validarImagem(file)) return;

    setMidiaFile(file);
    const reader = new FileReader();
    reader.onload = (ev) => {
      setMidiaBase64(ev.target.result);
    };
    reader.readAsDataURL(file);
  };

  const removeMedia = () => {
    setMidiaFile(null);
    setMidiaBase64(null);
  };

  // ── Preview da mensagem ───────────────────────────────────────────────────
  const previewMensagem = () => {
    return (mensagem || "").replace(/{nome}/g, "Maria da Silva");
  };

  // ── Clientes filtrados ────────────────────────────────────────────────────
  const clientesFiltrados = React.useMemo(() => {
    if (!filtroCliente) return clientes;
    const termo = filtroCliente.toLowerCase();
    return clientes.filter(c => c.nome.toLowerCase().includes(termo));
  }, [clientes, filtroCliente]);

  const totalClientPages = Math.max(1, Math.ceil(clientesFiltrados.length / CLIENTS_PER_PAGE));
  const clientesPaginados = clientesFiltrados.slice((clientPage - 1) * CLIENTS_PER_PAGE, clientPage * CLIENTS_PER_PAGE);

  async function handleAcao(campanha, acao) {
    if (acaoCampanha !== null) return;
    setAcaoCampanha(campanha.id);
    try {
      const { data } = await http.post("/whatsapp/campanhas/" + campanha.id + "/" + acao);
      setCampanhas(atuais => atuais.map(c => c.id === data.id ? { ...c, status: data.status } : c));
      toast.success({
        cancelar: "Campanha cancelada.",
        pausar: campanha.status === "agendada" ? "Agendamento pausado." : "Campanha pausada. Um envio já em processamento pode ser concluído.",
        retomar: data.status === "agendada" ? "Campanha retomada no horário agendado." : "Campanha retomada."
      }[acao]);
    } catch (error) {
      toast.error(error.response?.data?.detail || "Erro ao atualizar a campanha");
    } finally {
      setAcaoCampanha(null);
      loadCampanhas(true);
    }
  }

  async function abrirEdicao(campanha) {
    if (acaoCampanha !== null) return;
    setAcaoCampanha(campanha.id);
    try {
      const { data } = await http.get("/whatsapp/campanhas/" + campanha.id, { params: { edicao: "1" } });
      if (["agendada", "pausada"].includes(data.campanha.status)) {
        setCampanhaEdicao(data);
      } else {
        toast.error("A campanha mudou de status. Atualize e tente novamente.");
        loadCampanhas(true);
      }
    } catch {
      toast.error("Erro ao carregar campanha.");
    } finally {
      setAcaoCampanha(null);
    }
  }

  // ── Seleção Individual de Clientes ─────────────────────────────────────────
  const toggleClientSelection = (id) => {
    setSelectedIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  // ── Estimativa de tempo ────────────────────────────────────────────────────
  const estimativaEnvio = () => {
    const total = selectedIds.length;
    if (total <= 1) return null;
    const mediaSegundos = (intervaloMin + intervaloMax) / 2;
    const totalSegundos = (total - 1) * mediaSegundos;
    if (totalSegundos < 60) return `~${Math.round(totalSegundos)}s`;
    const minutos = Math.floor(totalSegundos / 60);
    const segs = Math.round(totalSegundos % 60);
    if (minutos < 60) return `~${minutos}min ${segs > 0 ? segs + "s" : ""}`;
    const horas = Math.floor(minutos / 60);
    const mins = minutos % 60;
    return `~${horas}h ${mins > 0 ? mins + "min" : ""}`;
  };

  // ── Enviar / Agendar ──────────────────────────────────────────────────────
  const handleSubmit = async () => {
    if (!mensagem.trim()) {
      toast.error("Escreva uma mensagem antes de enviar.");
      return;
    }
    if (selectedIds.length === 0) {
      toast.error("Selecione pelo menos um cliente para enviar.");
      return;
    }
    if (modoEnvio === "agendado" && dataAgendamento <= formatDateTimeBR(new Date(), true)) {
      toast.error("Informe uma data e hora futuras (Recife).");
      return;
    }
    setConfirmando(true);
  };

  const handleConfirmar = async () => {
    setSending(true);
    setConfirmando(false);
    try {
      const payload = {
        titulo,
        mensagem: mensagem.trim(),
        agendado_para: modoEnvio === "agendado" ? dataAgendamento : null,
        midia_base64: midiaBase64,
        midia_nome: midiaFile?.name,
        midia_tipo: midiaFile?.type,
        cliente_ids: selectedIds,
        ...(filtrarPeriodo && {
          periodo_atendimento: { filtro: filtroAtendimento, data_inicial: dataInicial, data_final: dataFinal }
        })
      };
      const { data: campanha } = await http.post("/whatsapp/campanhas", payload);
      if (modoEnvio === "agora") {
        toast.success(`Envio iniciado para ${campanha.total_clientes} cliente(s)! Acompanhe o progresso no histórico.`);
      } else {
        toast.success(`Campanha agendada para ${formatDateTimeBR(campanha.agendado_para)}.`);
      }
      setMensagem("");
      setTitulo("Mensagem em Massa");
      setMidiaFile(null);
      setMidiaBase64(null);
      setSelectedIds(clientes.map(c => c.id)); // Reset selection to all
      setFiltroStatus("");
      setPaginaCampanhas(1);
      setAba("campanhas");
    } catch (e) {
      toast.error(e.response?.data?.detail || "Erro ao criar campanha");
    } finally {
      setSending(false);
    }
  };

  // ─── Render ───────────────────────────────────────────────────────────────
  return (
    <div className="fade-in min-h-screen bg-zinc-50 p-4 text-zinc-800 dark:bg-zinc-950 dark:text-zinc-200 sm:p-6 lg:p-8">

      {/* Modal detalhe */}
      {campanhaDetalhe && (
        <CampanhaDetalheModal
          campanha={campanhaDetalhe}
          onClose={() => setCampanhaDetalhe(null)}
        />
      )}

      {campanhaEdicao && (
        <EditarCampanhaDialog
          {...campanhaEdicao}
          onClose={() => setCampanhaEdicao(null)}
          onSaved={() => {
            setCampanhaEdicao(null);
            toast.success("Campanha atualizada.");
            loadCampanhas(true);
          }}
        />
      )}

      <AlertDialog open={Boolean(campanhaParaCancelar)} onOpenChange={open => { if (!open) setCampanhaParaCancelar(null); }}>
        <AlertDialogContent className="w-[calc(100%-2rem)] rounded-xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Cancelar campanha?</AlertDialogTitle>
            <AlertDialogDescription className="break-words">
              A campanha <strong>{campanhaParaCancelar?.titulo}</strong> será cancelada. Essa ação é definitiva.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={acaoCampanha !== null}
              onClick={() => { if (campanhaParaCancelar) handleAcao(campanhaParaCancelar, "cancelar"); }}
            >
              Confirmar cancelamento
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Modal confirmação */}
      {confirmando && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setConfirmando(false)} />
          <div className="relative bg-white dark:bg-zinc-900 rounded-2xl shadow-2xl w-full max-w-sm border border-zinc-200 dark:border-zinc-800 p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/10 flex items-center justify-center shrink-0">
                <Megaphone className="w-5 h-5 text-emerald-500" />
              </div>
              <div>
                <h3 className="font-bold text-zinc-900 dark:text-zinc-100">Confirmar envio</h3>
                <p className="text-xs text-zinc-500">Esta ação não pode ser desfeita.</p>
              </div>
            </div>
            <div className="bg-zinc-50 dark:bg-zinc-950 rounded-xl p-3 text-sm text-zinc-700 dark:text-zinc-300 mb-4 space-y-1.5 border border-zinc-200 dark:border-zinc-800">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-emerald-500" />
                <span><strong>{selectedIds.length}</strong> clientes serão notificados</span>
              </div>
              <div className="flex items-center gap-2">
                {modoEnvio === "agora"
                  ? <><Send className="w-4 h-4 text-emerald-500" /><span>Envio <strong>inteligente</strong> em background</span></>
                  : <><Clock className="w-4 h-4 text-blue-500" /><span>Agendado para <strong>{formatarHorarioAgendado(dataAgendamento)}</strong> (Recife)</span></>
                }
              </div>
              <div className="flex items-center gap-2">
                <Timer className="w-4 h-4 text-amber-500" />
                <span>Intervalo: <strong>{intervaloMin}–{intervaloMax}s</strong> entre cada envio</span>
              </div>
              {estimativaEnvio() && (
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-zinc-400" />
                  <span>Tempo estimado: <strong>{estimativaEnvio()}</strong></span>
                </div>
              )}
            </div>
            <div className="flex gap-2">
              <Button variant="outline" className="flex-1" onClick={() => setConfirmando(false)}>Cancelar</Button>
              <Button
                onClick={handleConfirmar}
                className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
              >
                {modoEnvio === "agora" ? "Enviar agora" : "Agendar"}
              </Button>
            </div>
          </div>
        </div>
      )}

      <header className="mx-auto mb-6 max-w-[100rem] overflow-hidden rounded-2xl border border-emerald-900/10 bg-gradient-to-br from-emerald-50 via-white to-white dark:border-emerald-900/60 dark:from-emerald-950/60 dark:via-zinc-900 dark:to-zinc-900">
        <div className="px-4 py-4 sm:px-6 sm:py-5">
          <Button variant="ghost" size="sm"
            onClick={() => location.state?.abertaPeloMenu ? navigate(-1) : navigate("/", { replace: true })}
            className="-ml-2 mb-3 text-zinc-600 dark:text-zinc-300">
            <ArrowLeft /> Voltar
          </Button>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3 sm:gap-4">
              <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-emerald-800 text-white dark:bg-emerald-300 dark:text-emerald-950 sm:size-13">
                <Megaphone aria-hidden="true" className="size-5 sm:size-6" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">WhatsApp</p>
                <h1 className="text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50 sm:text-3xl">Mensagem em massa</h1>
              </div>
            </div>
            {aba === "campanhas" && (
              <Button onClick={() => setAba("nova")}
                className="h-10 w-full rounded-lg bg-emerald-800 px-4 text-white hover:bg-emerald-900 dark:bg-emerald-300 dark:text-emerald-950 dark:hover:bg-emerald-200 sm:w-auto">
                <Plus /> Nova campanha
              </Button>
            )}
            {aba === "nova" && (
              <Button variant="outline" onClick={() => setAba("campanhas")} className="h-10 w-full rounded-lg sm:w-auto">
                <ArrowLeft /> Voltar às campanhas
              </Button>
            )}
          </div>
        </div>
      </header>

      {aba === "campanhas" ? (
        <Card className="mx-auto max-w-[100rem] min-w-0 overflow-hidden rounded-2xl border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
            <h2 className="text-lg font-bold tracking-tight text-zinc-950 dark:text-zinc-50">Campanhas</h2>
            <div className="flex w-full items-center gap-2 sm:w-auto">
              <div className="relative min-w-0 flex-1">
                <ListFilter aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <select
                  aria-label="Filtrar campanhas por status"
                  value={filtroStatus}
                  onChange={e => { setFiltroStatus(e.target.value); setPaginaCampanhas(1); }}
                  className="h-10 w-full rounded-lg border border-input bg-background pr-3 pl-9 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:min-w-44"
                >
                  <option value="">Todos os status</option>
                  <option value="agendada">Agendadas</option>
                  <option value="enviando">Em andamento</option>
                  <option value="pausada">Pausadas</option>
                  <option value="enviada">Concluídas</option>
                  <option value="parcial">Concluídas com falhas</option>
                  <option value="falhou">Com falha</option>
                  <option value="cancelada">Canceladas</option>
                </select>
              </div>
              <Button variant="outline" size="icon" className="size-10 shrink-0" onClick={() => loadCampanhas(false)} aria-label="Atualizar campanhas">
                <RefreshCw className="w-4 h-4" />
              </Button>
            </div>
          </div>

          {erroCampanhas && <p role="alert" className="px-4 pb-4 text-sm text-red-600 sm:px-6 dark:text-red-400">Erro ao carregar campanhas.</p>}
          {loadingCampanhas ? (
            <p role="status" className="py-8 text-center text-sm text-muted-foreground">Carregando campanhas…</p>
          ) : campanhas.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">Nenhuma campanha encontrada.</p>
          ) : (
            <div className="border-t border-zinc-200 dark:border-zinc-800">
              <div aria-hidden="true" className="hidden grid-cols-[minmax(0,1fr)_10.5rem_minmax(7rem,0.55fr)_25rem] items-center gap-4 bg-zinc-50 px-6 py-3 text-xs font-semibold text-zinc-600 xl:grid dark:bg-zinc-950/50 dark:text-zinc-300">
                <span>Campanha</span>
                <span>Status</span>
                <span>Progresso</span>
                <span>Ações</span>
              </div>
              <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {campanhas.map(c => {
                  const enviados = c.enviados || 0;
                  const falhas = c.falhas || 0;
                  const processados = enviados + falhas;
                  const total = c.total_clientes || 0;
                  const ocupado = acaoCampanha !== null;
                  return (
                    <article key={c.id} className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-3 px-4 py-4 sm:px-6 xl:grid-cols-[minmax(0,1fr)_10.5rem_minmax(7rem,0.55fr)_25rem] xl:items-center xl:gap-4">
                      <div className="min-w-0">
                        <h3 className="break-words text-sm font-bold text-zinc-950 sm:text-base dark:text-zinc-100">{c.titulo}</h3>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {c.status === "agendada" ? "Agendada para " + formatDateTimeBR(c.agendado_para) : "Criada em " + formatDateTimeBR(c.criado_em)}
                        </p>
                      </div>
                      <div className="max-w-[8.5rem] justify-self-end xl:max-w-none xl:justify-self-start">
                        <StatusBadge status={c.status} />
                      </div>
                      <div className="col-span-full min-w-0 max-w-md space-y-1.5 xl:col-span-1 xl:max-w-none">
                        <div className="flex flex-wrap justify-between gap-x-2 text-xs text-muted-foreground">
                            <span><strong className="font-semibold text-zinc-900 tabular-nums dark:text-zinc-100">{enviados} / {total}</strong> enviados</span>
                            {falhas > 0 && <span className="text-red-600 dark:text-red-400">{falhas} com falha</span>}
                          </div>
                        {total > 0 && (
                          <div role="progressbar" aria-label="Envios processados" aria-valuemin={0} aria-valuemax={total} aria-valuenow={Math.min(processados, total)}
                            className="flex h-1.5 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                            <div className="bg-emerald-600 dark:bg-emerald-400" style={{ width: (enviados / total) * 100 + "%" }} />
                            <div className="bg-red-500" style={{ width: (falhas / total) * 100 + "%" }} />
                          </div>
                        )}
                      </div>
                      <div className="col-span-full flex flex-wrap items-center gap-1.5 xl:col-span-1">
                        {["agendada", "enviando"].includes(c.status) && (
                          <Button
                            disabled={ocupado}
                            onClick={() => handleAcao(c, "pausar")}
                            variant="outline"
                            size="sm"
                            className="h-9 border-amber-300 bg-amber-50 text-amber-950 hover:bg-amber-100 hover:text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200 dark:hover:bg-amber-950"
                          >
                            <Pause /> Pausar campanha
                          </Button>
                        )}
                        {c.status === "pausada" && (
                          <Button variant="outline" size="sm" className="h-9" disabled={ocupado} onClick={() => handleAcao(c, "retomar")}><Play /> Retomar campanha</Button>
                        )}
                        <Button variant="ghost" size="sm" className="h-9" onClick={() => setCampanhaDetalhe(c)}><Eye /> Detalhes</Button>
                        {["pausada", "agendada"].includes(c.status) && (
                          <Button variant="ghost" size="sm" className="h-9" disabled={ocupado} onClick={() => abrirEdicao(c)}><Pencil /> Editar</Button>
                        )}
                        {c.status === "agendada" && (
                          <Button variant="ghost" size="sm" className="h-9 text-red-700 dark:text-red-400" disabled={ocupado} onClick={() => setCampanhaParaCancelar(c)}><X /> Cancelar</Button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          )}
          {paginasCampanhas > 1 && (
            <div className="flex items-center justify-end gap-2 border-t px-4 py-3 text-sm sm:px-6">
              <Button variant="outline" size="icon" aria-label="Página anterior" disabled={paginaCampanhas <= 1} onClick={() => setPaginaCampanhas(p => p - 1)}><ChevronLeft /></Button>
              <span>{paginaCampanhas} de {paginasCampanhas}</span>
              <Button variant="outline" size="icon" aria-label="Próxima página" disabled={paginaCampanhas >= paginasCampanhas} onClick={() => setPaginaCampanhas(p => p + 1)}><ChevronRight /></Button>
            </div>
          )}
        </Card>
      ) : (
      <div className="mx-auto grid max-w-[100rem] grid-cols-1 gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">

        {/* ─── Coluna Esquerda: Composer ──────────────────────────────────── */}
        <div className="min-w-0 space-y-5">

          {/* Título da Campanha */}
          <Card className="p-5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-sm">
            <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2 mb-3">
              <Megaphone className="w-4 h-4 text-emerald-500" />
              Identificação da Campanha
            </h3>
            <div className="space-y-1.5">
              <Label htmlFor="titulo-campanha" className="text-xs">Título interno (não enviado ao cliente)</Label>
              <input
                id="titulo-campanha"
                type="text"
                value={titulo}
                onChange={e => setTitulo(e.target.value)}
                placeholder="Ex: Promoção de Julho, Aviso de Feriado..."
                className="w-full h-10 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
              />
            </div>
          </Card>

          {/* Mensagem */}
          <Card className="p-5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-emerald-500" />
                Mensagem
              </h3>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="xs"
                  className="text-xs text-zinc-500 relative overflow-hidden"
                >
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleMediaUpload}
                    className="absolute inset-0 opacity-0 cursor-pointer"
                    title="Anexar Imagem"
                  />
                  <Image className="w-3.5 h-3.5 mr-1" />
                  Imagem
                </Button>
                <Button
                  variant="outline"
                  size="xs"
                  onClick={() => setMensagem("Olá, {nome}! 🌟\n\nPassamos para avisar que temos uma novidade especial esperando por você.\n\nVenha nos visitar e aproveite!\n\nAté breve! 💚")}
                  className="text-xs text-zinc-500"
                >
                  Usar modelo
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
              {/* Textarea + variáveis */}
              <div className="space-y-3">
                <CampoMensagemCampanha
                  id="mensagem-massa"
                  value={mensagem}
                  onChange={setMensagem}
                  placeholder="Escreva sua mensagem aqui..."
                  className="min-h-[180px] font-mono text-sm bg-zinc-50 border-zinc-200 dark:bg-zinc-950 dark:border-zinc-800 focus:bg-white resize-none"
                />
                {/* Contador */}
                <div className="flex items-center justify-between text-xs text-zinc-400">
                  <span>{mensagem.length} caracteres</span>
                  <span className={mensagem.length > 1000 ? "text-amber-500" : ""}>
                    {mensagem.length > 1000 ? "Mensagem longa" : ""}
                  </span>
                </div>
              </div>

              {/* Preview WhatsApp */}
              <div className="space-y-2 lg:sticky lg:top-6">
                <div className="flex items-center gap-1.5">
                  <Eye className="w-3.5 h-3.5 text-emerald-500" />
                  <span className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">Prévia</span>
                </div>
                <div className="rounded-2xl bg-[#E5DDD5] dark:bg-zinc-950 p-4 border border-zinc-200 dark:border-zinc-800 relative overflow-hidden min-h-[180px]">
                  <div className="absolute inset-0 opacity-5 pointer-events-none" style={{ backgroundImage: "radial-gradient(#000 10%, transparent 10%)", backgroundSize: "20px 20px" }} />
                  {mensagem || midiaBase64 ? (
                    <div className="relative self-start bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 p-2 rounded-2xl rounded-tl-none shadow-sm max-w-[85%] text-sm whitespace-pre-wrap leading-relaxed">
                      {midiaBase64 && (
                        <div className="relative mb-2 w-full rounded-xl overflow-hidden group">
                          <img src={midiaBase64} alt="Preview" className="w-full object-cover rounded-xl max-h-[200px]" />
                          <button
                            onClick={removeMedia}
                            className="absolute top-2 right-2 p-1.5 bg-black/50 hover:bg-red-500/80 text-white rounded-full opacity-0 group-hover:opacity-100 transition-all"
                            title="Remover imagem"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                      <div className="px-1.5 pb-1">
                        {previewMensagem()}
                      </div>
                      <div className="text-[10px] text-zinc-400 text-right pr-1.5 pb-0.5">
                        {new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })} ✓✓
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-center h-full min-h-[140px] text-zinc-400 text-xs">
                      A prévia aparecerá aqui...
                    </div>
                  )}
                </div>
              </div>
            </div>
          </Card>

          {/* Agendamento */}
          <Card className="p-5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-sm">
            <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2 mb-4">
              <Calendar className="w-4 h-4 text-emerald-500" />
              Quando enviar?
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
              {/* Agora */}
              <button
                type="button"
                onClick={() => setModoEnvio("agora")}
                className={`p-4 rounded-xl border text-left transition-all ${
                  modoEnvio === "agora"
                    ? "border-emerald-500 bg-emerald-50/10 ring-2 ring-emerald-500/20 text-emerald-950 dark:text-emerald-100"
                    : "border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-950/30"
                }`}
              >
                <span className="flex items-center gap-2 text-sm font-bold mb-1">
                  <Radio className={`w-4 h-4 ${modoEnvio === "agora" ? "text-emerald-500 animate-pulse" : "text-zinc-400"}`} />
                  Enviar Agora
                </span>
                <span className="text-xs text-zinc-500 dark:text-zinc-400">O envio começa imediatamente em background</span>
              </button>

              {/* Agendar */}
              <button
                type="button"
                onClick={() => setModoEnvio("agendado")}
                className={`p-4 rounded-xl border text-left transition-all ${
                  modoEnvio === "agendado"
                    ? "border-blue-500 bg-blue-50/10 ring-2 ring-blue-500/20 text-blue-950 dark:text-blue-100"
                    : "border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-950/30"
                }`}
              >
                <span className="flex items-center gap-2 text-sm font-bold mb-1">
                  <Clock className={`w-4 h-4 ${modoEnvio === "agendado" ? "text-blue-500" : "text-zinc-400"}`} />
                  Agendar para depois
                </span>
                <span className="text-xs text-zinc-500 dark:text-zinc-400">Escolha data e hora para o disparo</span>
              </button>
            </div>

            {modoEnvio === "agendado" && (
              <div className="space-y-1.5 animate-in fade-in slide-in-from-top-2 duration-200">
                <Label htmlFor="data-agendamento" className="text-xs">Data e hora do envio (Recife)</Label>
                <input
                  id="data-agendamento"
                  type="datetime-local"
                  value={dataAgendamento}
                  onChange={e => setDataAgendamento(e.target.value)}
                  min={formatDateTimeBR(new Date(), true)}
                  className="w-full h-10 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                />
                <p className="text-xs text-zinc-400">
                  O servidor processará a campanha automaticamente no horário selecionado.
                </p>
              </div>
            )}
          </Card>

          {/* Envio Inteligente */}
          <Card className="p-5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                <Shield className="w-4 h-4 text-amber-500" />
                Envio Inteligente
              </h3>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
                <Zap className="w-3 h-3" /> Anti-bloqueio
              </span>
            </div>

            <div className="rounded-xl border border-amber-200 dark:border-amber-900/30 bg-amber-50/50 dark:bg-amber-950/10 p-3 mb-4">
              <p className="text-xs text-amber-700 dark:text-amber-400 leading-relaxed flex items-start gap-2">
                <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                As mensagens são enviadas uma por vez com intervalos aleatórios entre cada disparo, simulando comportamento humano e reduzindo o risco de bloqueio pelo WhatsApp.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 mb-4">
              <div className="space-y-1.5">
                <Label htmlFor="intervalo-min" className="text-xs flex items-center gap-1">
                  <Timer className="w-3 h-3 text-zinc-400" />
                  Intervalo mínimo
                </Label>
                <div className="relative">
                  <input
                    id="intervalo-min"
                    type="number"
                    min={1}
                    max={60}
                    value={intervaloMin}
                    onChange={e => {
                      const v = Math.max(1, Math.min(60, parseInt(e.target.value) || 1));
                      setIntervaloMin(v);
                      if (v > intervaloMax) setIntervaloMax(v);
                    }}
                    className="w-full h-10 px-3 pr-8 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-amber-500/50 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-zinc-400 font-semibold">seg</span>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="intervalo-max" className="text-xs flex items-center gap-1">
                  <Timer className="w-3 h-3 text-zinc-400" />
                  Intervalo máximo
                </Label>
                <div className="relative">
                  <input
                    id="intervalo-max"
                    type="number"
                    min={1}
                    max={120}
                    value={intervaloMax}
                    onChange={e => {
                      const v = Math.max(intervaloMin, Math.min(120, parseInt(e.target.value) || intervaloMin));
                      setIntervaloMax(v);
                    }}
                    className="w-full h-10 px-3 pr-8 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-amber-500/50 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-zinc-400 font-semibold">seg</span>
                </div>
              </div>
            </div>

            <Button
              variant="outline"
              size="sm"
              disabled={salvandoIntervalo}
              onClick={() => salvarIntervalo(intervaloMin, intervaloMax)}
              className="w-full text-xs h-8 hover:bg-amber-50 hover:text-amber-700 hover:border-amber-300 dark:hover:bg-amber-950/20 dark:hover:text-amber-400"
            >
              {salvandoIntervalo ? (
                <><Loader2 className="w-3 h-3 animate-spin mr-1" /> Salvando...</>
              ) : (
                <><CheckCircle2 className="w-3 h-3 mr-1" /> Salvar intervalo</>
              )}
            </Button>

            {selectedIds.length > 1 && estimativaEnvio() && (
              <div className="mt-3 p-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 flex items-center gap-2">
                <Clock className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Tempo estimado para <strong className="text-zinc-700 dark:text-zinc-300">{selectedIds.length} clientes</strong>: <strong className="text-emerald-600 dark:text-emerald-400">{estimativaEnvio()}</strong>
                </p>
              </div>
            )}
          </Card>

        </div>

        {/* ─── Coluna Direita: Clientes elegíveis ───────────────────────── */}
        <div className="min-w-0 space-y-5">

          {/* Clientes elegíveis */}
          <Card className="p-5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                <Users className="w-4 h-4 text-emerald-500" />
                Clientes elegíveis
              </h3>
              <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/30 px-2.5 py-0.5 rounded-full">
                {selectedIds.length} / {clientes.length}
              </span>
            </div>

            <fieldset disabled={sending} className="mb-3 space-y-2">
              <div className="space-y-1">
                <Label htmlFor="filtro-atendimento" className="text-xs">Filtrar por atendimento</Label>
                <select
                  id="filtro-atendimento"
                  value={filtroAtendimento}
                  onChange={e => {
                    const filtro = e.target.value;
                    limparDestinatarios(!filtro || periodoValido);
                    setFiltroAtendimento(filtro);
                  }}
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="">Todas as clientes elegíveis</option>
                  <option value="atendidas">Clientes atendidas no período</option>
                  <option value="nao_atendidas">Clientes não atendidas no período</option>
                </select>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="atendimento-data-inicial" className="text-xs">Data inicial</Label>
                  <Input
                    id="atendimento-data-inicial"
                    type="date"
                    disabled={!filtrarPeriodo}
                    value={dataInicial}
                    max={dataFinal || undefined}
                    onChange={e => {
                      const data = e.target.value;
                      limparDestinatarios(Boolean(data && dataFinal && data <= dataFinal));
                      setDataInicial(data);
                    }}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="atendimento-data-final" className="text-xs">Data final</Label>
                  <Input
                    id="atendimento-data-final"
                    type="date"
                    disabled={!filtrarPeriodo}
                    value={dataFinal}
                    min={dataInicial || undefined}
                    onChange={e => {
                      const data = e.target.value;
                      limparDestinatarios(Boolean(data && dataInicial && dataInicial <= data));
                      setDataFinal(data);
                    }}
                  />
                </div>
              </div>
            </fieldset>

            <div className="mb-2">
              <input
                type="text"
                value={filtroCliente}
                onChange={e => { setFiltroCliente(e.target.value); setClientPage(1); }}
                placeholder="Buscar cliente..."
                className="w-full h-8 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
            </div>

            <div className="flex gap-2 mb-3">
              <Button
                variant="outline"
                size="xs"
                onClick={() => setSelectedIds(clientes.map(c => c.id))}
                className="text-[10px] h-6 py-0.5 px-2 flex-1 hover:bg-emerald-50 hover:text-emerald-600 dark:hover:bg-emerald-950/20"
              >
                Marcar Todos
              </Button>
              <Button
                variant="outline"
                size="xs"
                onClick={() => setSelectedIds([])}
                className="text-[10px] h-6 py-0.5 px-2 flex-1 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/20"
              >
                Desmarcar Todos
              </Button>
            </div>

            {loadingClientes ? (
              <div className="py-6 flex items-center justify-center">
                <Loader2 className="w-5 h-5 animate-spin text-emerald-500" />
              </div>
            ) : clientes.length === 0 ? (
              <div className="py-6 text-center text-xs text-zinc-400 flex flex-col items-center gap-2">
                <AlertCircle className="w-6 h-6" />
                <span>{filtrarPeriodo
                  ? (periodoValido ? "Nenhuma cliente elegível no período" : "Informe um período válido")
                  : "Nenhum cliente com telefone"}</span>
              </div>
            ) : (
              <>
                {filtroCliente && (
                  <div className="mb-2 text-[11px] text-zinc-400">
                    {clientesFiltrados.length} resultado{clientesFiltrados.length !== 1 ? "s" : ""} encontrado{clientesFiltrados.length !== 1 ? "s" : ""}
                  </div>
                )}
                <div className="max-h-96 overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-800 rounded-xl border border-zinc-100 dark:border-zinc-800">
                  {clientesPaginados.map(c => {
                    const isSelected = selectedIds.includes(c.id);
                    return (
                      <div
                        key={c.id}
                        onClick={() => toggleClientSelection(c.id)}
                        className="flex items-center gap-2.5 px-3 py-2 cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-950/30 transition-colors select-none"
                      >
                        <div className="w-7 h-7 rounded-full bg-emerald-100 dark:bg-emerald-950/50 flex items-center justify-center shrink-0">
                          <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                            {c.nome.charAt(0).toUpperCase()}
                          </span>
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">{c.nome}</div>
                          <div className="text-[10px] text-zinc-400">{c.telefone}</div>
                        </div>
                        {isSelected ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                        ) : (
                          <div className="w-4 h-4 rounded-full border border-zinc-300 dark:border-zinc-700 shrink-0 transition-all hover:border-zinc-400" />
                        )}
                      </div>
                    );
                  })}
                  {clientesFiltrados.length === 0 && filtroCliente && (
                    <div className="px-3 py-4 text-center text-xs text-zinc-400">
                      Nenhum cliente encontrado para "{filtroCliente}"
                    </div>
                  )}
                </div>
                {totalClientPages > 1 && (
                  <div className="flex items-center justify-between mt-2.5 px-1">
                    <span className="text-[10px] text-zinc-400">
                      {(clientPage - 1) * CLIENTS_PER_PAGE + 1}–{Math.min(clientPage * CLIENTS_PER_PAGE, clientesFiltrados.length)} de {clientesFiltrados.length}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => setClientPage(p => Math.max(1, p - 1))}
                        disabled={clientPage === 1}
                        className="p-1 rounded-md text-zinc-400 hover:text-zinc-600 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-30 disabled:cursor-not-allowed transition"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <span className="text-[10px] font-semibold text-zinc-600 dark:text-zinc-400 min-w-[3rem] text-center">
                        {clientPage} / {totalClientPages}
                      </span>
                      <button
                        onClick={() => setClientPage(p => Math.min(totalClientPages, p + 1))}
                        disabled={clientPage === totalClientPages}
                        className="p-1 rounded-md text-zinc-400 hover:text-zinc-600 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-30 disabled:cursor-not-allowed transition"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}

            <div className="mt-3 p-2.5 rounded-lg bg-blue-50 dark:bg-blue-950/20 border border-blue-100 dark:border-blue-900/30 flex items-start gap-2">
              <Info className="w-3.5 h-3.5 text-blue-500 mt-0.5 shrink-0" />
              <p className="text-[11px] text-blue-600 dark:text-blue-400 leading-relaxed">
                Apenas clientes com telefone cadastrado e não excluídos receberão a mensagem.
              </p>
            </div>
          </Card>

        </div>
          <div className="flex justify-end xl:col-span-2">
            <Button
              onClick={handleSubmit}
              disabled={sending || loadingClientes || !mensagem.trim() || selectedIds.length === 0}
              className="w-full bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-600 dark:hover:bg-emerald-700 text-white font-bold h-11 px-4 rounded-xl shadow-sm flex items-center gap-2 text-sm disabled:opacity-50 sm:w-auto"
            >
              {sending ? (
                <><Loader2 className="w-4 h-4 animate-spin" /> Processando...</>
              ) : modoEnvio === "agora" ? (
                <><Send className="w-4 h-4" /> Enviar para {selectedIds.length} cliente{selectedIds.length !== 1 ? "s" : ""}</>
              ) : (
                <><Clock className="w-4 h-4" /> Agendar Envio</>
              )}
            </Button>
          </div>
      </div>
      )}
    </div>
  );
}
