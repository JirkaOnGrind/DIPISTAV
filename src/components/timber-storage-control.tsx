import { useEffect, useId, useMemo, useState } from "react";
import { Minus, Plus, RotateCcw } from "lucide-react";
import type { ProductVariant } from "@/lib/product-catalog";
import { getTimberStorage, isUnsortedTimber, type TimberLayout } from "@/lib/timber-storage";

function DimensionControl({
  label,
  value,
  min,
  max,
  step,
  onChange,
  adjusted,
  descriptionId,
}: {
  label: string;
  value?: number;
  min: number;
  max: number;
  step: number;
  onChange: (cm: number | undefined) => void;
  adjusted?: boolean;
  descriptionId?: string;
}) {
  const inputId = useId();
  const [draft, setDraft] = useState(value === undefined ? "" : String(value));
  useEffect(() => {
    setDraft((current) =>
      (current.trim() && Number(current.replace(",", ".")) === value) ||
      (value === undefined && !current.trim())
        ? current
        : value === undefined
          ? ""
          : String(value),
    );
  }, [value]);
  const commit = (skipUnchanged = false) => {
    const number = Number(draft.replace(",", "."));
    if (!draft.trim()) {
      onChange(undefined);
      return;
    }
    if (draft.trim() && Number.isFinite(number)) {
      const next = Math.min(max, Math.max(min, number));
      setDraft(String(next));
      if (!skipUnchanged || next !== value) onChange(next);
    } else setDraft(value === undefined ? "" : String(value));
  };
  const increment = (direction: number) => {
    const next = Math.min(
      max,
      Math.max(min, Math.round(((value ?? 0) + direction * step) * 100) / 100),
    );
    setDraft(String(next));
    onChange(next);
  };
  return (
    <div className="timber-plan-axis" data-adjusted={adjusted || undefined}>
      <label htmlFor={inputId}>{label}</label>
      <div className="timber-plan-stepper">
        <button
          type="button"
          aria-label={`Zmenšit: ${label}`}
          disabled={value === undefined || value <= min}
          onClick={() => increment(-1)}
        >
          <Minus size={18} aria-hidden="true" />
        </button>
        <input
          id={inputId}
          type="text"
          inputMode="decimal"
          placeholder="Bez omezení"
          aria-label={`${label} přesně`}
          aria-describedby={adjusted ? descriptionId : undefined}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => commit(true)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              commit();
              e.currentTarget.select();
            }
            if (e.key === "Escape") setDraft(value === undefined ? "" : String(value));
            if (e.key === "ArrowUp" || e.key === "ArrowDown") {
              e.preventDefault();
              increment(e.key === "ArrowUp" ? 1 : -1);
            }
          }}
        />
        <button
          type="button"
          aria-label={`Zvětšit: ${label}`}
          disabled={value !== undefined && value >= max}
          onClick={() => increment(1)}
        >
          <Plus size={18} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

export function TimberStorageControl({
  variant,
  quantity,
  preferred,
  onChange,
}: {
  variant: ProductVariant;
  quantity: number;
  preferred?: TimberLayout;
  onChange: (value: TimberLayout | undefined) => void;
}) {
  const storage = useMemo(
    () => getTimberStorage(variant, quantity, preferred),
    [variant, quantity, preferred],
  );
  const space = typeof preferred === "object" && "space" in preferred ? preferred.space : null;
  const unsorted = isUnsortedTimber(variant);
  const changeAxis = (axis: "width" | "height" | "length", cm: number | undefined) =>
    onChange({
      space: {
        ...space,
        [axis]: cm === undefined ? undefined : cm * 10,
      },
    });
  const dimensions = [
    {
      axis: "width" as const,
      label: "Max. šířka (cm)",
      value: space?.width,
      step: unsorted
        ? Math.min(...variant.volumeCalculation!.memberWidthsCm)
        : variant.dimensions!.widthMm! / 10,
    },
    {
      axis: "height" as const,
      label: "Max. výška (cm)",
      value: space?.height,
      step: storage.height / 10,
    },
    {
      axis: "length" as const,
      label: "Dostupná délka (cm)",
      value: space?.length,
      step: storage.pieceLength / 10,
    },
  ];
  return (
    <section
      data-storage-control
      role="group"
      aria-label="Prostor na uložení"
      className="product-configurator-group timber-planner"
    >
      <div className="timber-plan-heading">
        <span>Prostor na uložení</span>
        <button
          type="button"
          aria-label={space ? "Zrušit omezení prostoru" : "Zadat prostor pro uložení"}
          onClick={() =>
            onChange(
              space
                ? undefined
                : {
                    space: {},
                  },
            )
          }
        >
          {space ? (
            <>
              <RotateCcw size={12} /> Zrušit
            </>
          ) : (
            "Zadat"
          )}
        </button>
      </div>
      {space && (
        <div className="timber-plan-axes">
          {dimensions.map(({ axis, label, value, step }) => (
            <DimensionControl
              key={axis}
              label={label}
              value={value === undefined ? undefined : value / 10}
              min={0}
              max={Math.max(10000, (value ?? 0) / 10)}
              step={step}
              onChange={(cm) => changeAxis(axis, cm)}
            />
          ))}
        </div>
      )}
    </section>
  );
}
