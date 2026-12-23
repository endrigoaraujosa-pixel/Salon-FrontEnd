import React from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth";
import { PageHeader } from "../components/Page";
import NavigationCard from "../components/NavigationCard";
import { Sliders, ShieldCheck, Building, MessageCircle, Lock } from "lucide-react";

export default function Configuracoes() {
  const navigate = useNavigate();
  const { user } = useAuth();

  const isAdmin = user?.role === "admin";
  const permissoes = user?.perfil?.permissoes || {};

  const hasPermission = (permKey) => {
    if (isAdmin) return true;
    if (permissoes[permKey] === true) return true;
    // Verifica permissões agrupadas (ex: "perfis" verifica se tem "perfis.algo")
    const hasGroup = Object.keys(permissoes).some(
      k => k.startsWith(`${permKey}.`) && permissoes[k] === true
    );
    if (hasGroup) return true;
    // Retrocompatibilidade formato antigo
    if (permissoes.menus && permissoes.menus[permKey] === true) return true;
    return false;
  };

  const options = [
    {
      title: "Perfis de Acesso",
      description: "Gerencie perfis de acesso (Administrador, Funcionário) e configure permissões de menus, ações e visibilidade financeira.",
      icon: ShieldCheck,
      route: "/configuracoes/perfis-acesso",
      permKey: "configuracoes.perfis_acesso",
      color: "text-blue-500",
      bgColor: "bg-blue-55 dark:bg-blue-950/20"
    },
    {
      title: "Empresas",
      description: "Cadastre e edite as informações de sua empresa (Nome Fantasia, CNPJ, Inscrição Estadual, etc.).",
      icon: Building,
      route: "/configuracoes/empresa",
      permKey: "configuracoes.empresa",
      color: "text-indigo-500",
      bgColor: "bg-indigo-50 dark:bg-indigo-950/20"
    },
    {
      title: "WhatsApp",
      description: "Gerencie a rotina de envio automático de lembretes de agendamento via WhatsApp.",
      icon: MessageCircle,
      route: "/configuracoes/whatsapp",
      permKey: "configuracoes.whatsapp",
      color: "text-emerald-600 dark:text-emerald-450",
      bgColor: "bg-emerald-50 dark:bg-emerald-950/15"
    },
    {
      title: "Configurações",
      description: "Gerencie as diretrizes e regras gerais do sistema, como o controle de valores de agendamentos.",
      icon: Sliders,
      route: "/configuracoes/gerais",
      permKey: "configuracoes.sistema",
      color: "text-purple-600 dark:text-purple-450",
      bgColor: "bg-purple-50 dark:bg-purple-950/15"
    },
    {
      title: "Agendamento Online",
      description: "Defina os dias e horários de funcionamento disponíveis para o portal de agendamento online.",
      icon: Sliders,
      route: "/configuracoes/agendamento-online",
      permKey: "configuracoes.sistema",
      color: "text-amber-500",
      bgColor: "bg-amber-50 dark:bg-amber-950/15"
    }
  ];


  return (
    <div className="p-6 lg:p-8 fade-in min-h-screen bg-zinc-50 dark:bg-zinc-950 text-zinc-800 dark:text-zinc-200">
      <PageHeader 
        overline="Painel de Controle" 
        title="Configurações do Sistema" 
      />

      <div className="mt-6 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
        {options.map((opt) => (
          <NavigationCard
            key={opt.route}
            option={opt}
            enabled={hasPermission(opt.permKey) && Boolean(opt.route)}
            unavailableLabel="Sem permissão de acesso"
            unavailableIcon={Lock}
          />
        ))}
      </div>
    </div>
  );
}
