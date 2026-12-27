import { useMemo } from "react";
import type { ProductVariant } from "@/lib/product-catalog";
import { TimberIllustration } from "@/components/timber-illustration";
import {
  getTimberStorage,
  getTimberCapacity,
  formatTimberDimension,
  type TimberLayout,
} from "@/lib/timber-storage";
import { formatDecimal } from "@/lib/site";

export function TimberStorageViewer({
  variant,
  quantity,
  title,
  storageOption,
}: {
  variant: ProductVariant;
  quantity: number;
  title: string;
  storageOption?: TimberLayout;
}) {
  const storage = useMemo(
    () => getTimberStorage(variant, quantity, storageOption),
    [variant, quantity, storageOption],
  );
  const space =
    typeof storageOption === "object" && "space" in storageOption ? storageOption.space : null;
  const capacity =
    space?.width !== undefined && space.height !== undefined && space.length !== undefined
      ? getTimberCapacity(variant, space.width, space.height, space.length).capacity
      : null;
  const unit = storage.unsorted ? "m³" : "ks";
  const remaining = storage.unsorted ? storage.outsideVolumeM3 : storage.outsideCount;
  const limits = [
    space?.width === undefined ? null : `Max. šířka: ${formatTimberDimension(space.width)}`,
    space?.height === undefined ? null : `Max. výška: ${formatTimberDimension(space.height)}`,
    space?.length === undefined ? null : `Dostupná délka: ${formatTimberDimension(space.length)}`,
  ]
    .filter(Boolean)
    .join(" · ");
  const caption =
    capacity === null
      ? limits
      : `Kapacita prostoru: ${storage.unsorted ? "≈ " : ""}${formatDecimal(capacity, storage.unsorted ? 2 : 0)} ${unit}.`;
  if (quantity <= 0)
    return (
      <div
        data-empty-storage
        className="grid h-full w-full place-items-center p-6 text-center text-sm text-[#70451F]"
      >
        Vybrané řezivo se do zadaného prostoru nevejde.
      </div>
    );
  return (
    <div data-timber-storage className="flex h-full min-h-0 w-full flex-col">
      <div className="min-h-0 flex-1 px-2 pt-1">
        <TimberIllustration
          variant={variant}
          quantity={quantity}
          title={title}
          storageOption={storageOption}
          dimensions
        />
      </div>
      <div className="timber-storage-controls shrink-0 border-t border-[#A86D38]/15 bg-[#FCFAF5] px-4 py-2 text-[#70451F]">
        <p className="m-0 text-center text-sm font-bold tabular-nums" data-storage-summary>
          {storage.piles > 0 ? (
            <>
              {formatTimberDimension(storage.length)} × {formatTimberDimension(storage.stackWidth)}{" "}
              × {formatTimberDimension(storage.stackHeight)}
            </>
          ) : (
            "Celé množství je mimo zadaný prostor."
          )}
        </p>
        <p
          className="m-0 mt-0.5 text-center text-[10px] leading-3.5"
          role="status"
          data-space-capacity={capacity === null ? undefined : ""}
          data-space-overflow={storage.outsideCount > 0 || undefined}
        >
          {caption}
          {remaining > 0
            ? `${caption ? " · " : ""}${formatDecimal(remaining, storage.unsorted ? 2 : 0)} ${unit} je potřeba uložit jinde.`
            : ""}
        </p>
        {storage.unsorted && (
          <p className="m-0 mt-0.5 text-center text-[10px] leading-3.5" data-model-storage>
            Modelová skladba; skutečný počet a poměr šířek se může lišit.
          </p>
        )}
      </div>
    </div>
  );
}
