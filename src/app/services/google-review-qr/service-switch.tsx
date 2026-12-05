"use client";

import { bestValue, serviceLabel, type Service } from "./plan-format";

/** One button per choice (QR code / Auto-replies / Both, and Google posts once on sale). The biggest bundle carries a best-value tag. */
export default function ServiceSwitch({
  services,
  value,
  onChange,
  small = false,
}: {
  services: Service[];
  value: Service;
  onChange: (s: Service) => void;
  small?: boolean;
}) {
  const best = bestValue(services);
  // Up to three sit in one row. More than that (once Google posts are on sale) wrap: two a row on phones.
  const many = services.length > 3;
  return (
    // Phones: equal columns across the width, the tag under the name. Wider screens: one pill row.
    <div
      role="radiogroup"
      aria-label="Service"
      style={{ gridTemplateColumns: `repeat(${many ? 2 : services.length}, minmax(0, 1fr))` }}
      className={`grid w-full rounded-[22px] bg-white p-1 shadow-[0_1px_2px_rgba(16,42,67,0.06)] ring-1 ring-[#102A43]/10 sm:inline-flex sm:w-auto ${many ? "sm:flex-wrap sm:rounded-[26px]" : "sm:rounded-full"}`}
    >
      {services.map((s) => {
        const on = s === value;
        return (
          <button
            type="button"
            role="radio"
            aria-checked={on}
            key={s}
            onClick={() => onChange(s)}
            className={`flex flex-col items-center justify-center gap-0.5 whitespace-nowrap rounded-[18px] px-2 py-2 text-[13px] font-semibold leading-tight transition sm:flex-row sm:gap-1.5 sm:rounded-full ${small ? "sm:px-3.5 sm:py-2" : "sm:px-5 sm:py-2.5 sm:text-sm"} ${
              on ? "bg-[#102A43] text-white shadow-[0_8px_18px_-10px_rgba(16,42,67,0.8)]" : "text-[#102A43]/70 hover:text-[#102A43]"
            }`}
          >
            {serviceLabel(s, services)}
            {s === best && (
              <span className={`rounded-full px-1.5 py-px text-[9px] font-bold uppercase tracking-wide sm:text-[10px] ${on ? "bg-sky-400/20 text-sky-100" : "bg-sky-50 text-[#0369A1]"}`}>
                Best value
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
