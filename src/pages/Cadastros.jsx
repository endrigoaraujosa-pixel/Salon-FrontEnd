import React from "react";
import { useNavigate } from "react-router-dom";
import { PageHeader } from "../components/Page";
import NavigationCard from "../components/NavigationCard";
import { CreditCard, Users, Tag, Layers, Landmark } from "lucide-react";

export default function Cadastros() {
  const navigate = useNavigate();

  const options = [
    {
      title: "Fornecedores",
      description: "Gerencie a network de parceiros e fornecedores de produtos e serviços para suas compras e custos.",
      icon: Users,
      route: "/cadastros/fornecedores",
      active: true,
      color: "text-[#84A59D]",
      bgColor: "bg-[#EAF0EE] dark:bg-[#3A4F4A]/20"
    },
    {
      title: "Tipos de Pagamento",
      description: "Gerencie as formas de recebimento aceitas e configure as taxas de operadoras para cartões.",
      icon: CreditCard,
      route: "/cadastros/tipo-pagamento",
      active: true,
      color: "text-indigo-500",
      bgColor: "bg-indigo-50 dark:bg-indigo-950/20"
    },
    {
      title: "Adquirentes",
      description: "Cadastre e configure as adquirentes (maquinetas) de cartão utilizadas pelo estabelecimento.",
      icon: Landmark,
      route: "/cadastros/adquirentes",
      active: true,
      color: "text-violet-500",
      bgColor: "bg-violet-50 dark:bg-violet-950/20"
    },
    {
      title: "Descontos",
      description: "Cadastre e configure cupons e regras de descontos promocionais para vendas e agendamentos.",
      icon: Tag,
      route: "/cadastros/descontos",
      active: true,
      color: "text-amber-500",
      bgColor: "bg-amber-50 dark:bg-amber-950/20"
    },
    {
      title: "Motivos de Estoque",
      description: "Cadastre e configure os motivos de movimentação e ajustes de estoque para a rotina do salão.",
      icon: Layers,
      route: "/cadastros/motivos-estoque",
      active: true,
      color: "text-[#E07A5F]",
      bgColor: "bg-[#FDF0ED] dark:bg-[#E07A5F]/15"
    }
  ];

  return (
    <div className="p-6 lg:p-8 fade-in min-h-screen bg-zinc-50 dark:bg-zinc-950 text-zinc-800 dark:text-zinc-200">
      <PageHeader 
        overline="Cadastros do Sistema" 
        title="Painel de Cadastros" 
      />

      <div className="mt-6 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
        {options.map((opt) => (
          <NavigationCard
            key={opt.route}
            option={opt}
            enabled={opt.active && Boolean(opt.route)}
            unavailableLabel="Em breve"
          />
        ))}
      </div>
    </div>
  );
}
