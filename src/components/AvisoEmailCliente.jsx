import React, { useEffect, useRef, useState } from "react";
import { Info } from "lucide-react";
import { emailClienteValido } from "../lib/emailCliente";

export function useEmailCliente(email, aberto) {
  const ref = useRef(null);
  const [mostrar, setMostrar] = useState(false);
  const valido = emailClienteValido(email);
  const visivel = mostrar && !valido && aberto;

  useEffect(() => {
    if (!aberto || valido) setMostrar(false);
  }, [aberto, valido]);

  function validar() {
    if (valido) return true;
    setMostrar(true);
    ref.current?.focus();
    requestAnimationFrame(() => ref.current?.scrollIntoView({ block: "center" }));
    return false;
  }

  return {
    validar,
    visivel,
    input: {
      ref,
      id: "email-cliente",
      "aria-invalid": visivel,
      "aria-describedby": visivel ? "aviso-email-cliente" : undefined
    }
  };
}

export function AvisoEmailCliente() {
  return (
    <div id="aviso-email-cliente" role="status"
      className="flex items-start gap-2 rounded-lg border border-[#84A59D]/40 bg-[#F0F7F5] p-3 text-sm leading-5 text-[#30594F] dark:bg-[#203833] dark:text-[#D1EAE4]">
      <Info aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="min-w-0 break-words">
        <p className="font-semibold">O formato do e-mail está incorreto</p>
        <p className="mt-1">Corrija o endereço ou deixe o campo em branco</p>
      </div>
    </div>
  );
}

