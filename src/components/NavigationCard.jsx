import React from "react";
import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";

export default function NavigationCard({ option, enabled, unavailableLabel, unavailableIcon: UnavailableIcon }) {
  const { title, description, icon: Icon, route, color, bgColor } = option;
  const cardClass = "flex min-w-0 items-start gap-3 rounded-xl border border-zinc-200 bg-white p-3.5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900";
  const content = (
    <>
      <span className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${bgColor} ${enabled ? color : "text-zinc-400 dark:text-zinc-500"}`}>
        <Icon aria-hidden="true" className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-1.5">
          <h3 className="font-display text-sm font-semibold leading-5 text-zinc-800 dark:text-zinc-100">{title}</h3>
          {enabled ? (
            <ChevronRight aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-zinc-400" />
          ) : UnavailableIcon && (
            <UnavailableIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-zinc-400" />
          )}
        </div>
        <p className="mt-1 text-xs leading-4 text-zinc-500 dark:text-zinc-400">{description}</p>
        {!enabled && <p className="mt-1 text-xs font-medium text-zinc-600 dark:text-zinc-400">{unavailableLabel}</p>}
      </div>
    </>
  );

  if (!enabled) return <div className={cardClass}>{content}</div>;

  return (
    <Link
      to={route}
      className={`${cardClass} transition hover:border-[#84A59D] hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#84A59D]`}
    >
      {content}
    </Link>
  );
}
