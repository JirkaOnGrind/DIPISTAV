import { useEffect, useMemo, useRef, useState } from "react";
import { Mail, ShoppingCart } from "lucide-react";
import { QuantitySelector } from "@/components/quantity-selector";
import { PerformanceProfiler } from "@/components/performance-profiler";
import { ProductHeader } from "@/components/product-header";
import { SiteShell } from "@/components/site-shell";
import { Button } from "@/components/ui/button";
import { WoodVisualizer, type WoodVisualizerHandle } from "@/components/wood-visualizer";
import { useCartActions } from "@/lib/cart";
import {
  getDefaultModeId,
  getDefaultTimberSelection,
  getEffectiveQuantityPolicy,
  getSelectionLabel,
  getSelectionOptions,
  getVariantDetails,
  getVariantTitle,
  normalizeSelection,
  resolveProductVariant,
  type ProductCategory,
  type SelectOption,
} from "@/lib/product-catalog";
import { calculateVariantQuote } from "@/lib/pricing";
import { COMPANY_EMAIL_HREF, formatCurrency, formatDecimal } from "@/lib/site";
import { isDirectVolumeVariant } from "@/lib/timber-dynamic-artwork";
import { TIMBER_DEFAULT_QUANTITIES, type TimberLayout } from "@/lib/timber-storage";
import { hasPhysicalTimberGeometry } from "@/lib/timber-geometry";
import { TimberStorageControl } from "@/components/timber-storage-control";
import { useMediaViewMode } from "@/lib/media-view-mode";

function ProductSelect({
  value,
  onChange,
  options,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  label: string;
}) {
  const isFixed = options.length === 1;

  if (options.length === 0) return null;

  if (isFixed) {
    return (
      <div className="block" aria-label={`${label}: ${options[0].label}`}>
        <span className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
          {label}
        </span>
        <div className="flex h-12 items-center rounded-2xl border border-[#234A33]/8 bg-[#F6F4EE] px-4 text-sm font-bold text-[#1E293B]">
          {options[0].label}
        </div>
      </div>
    );
  }

  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
        {label}
      </span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-12 w-full cursor-pointer rounded-2xl border border-border bg-white px-4 text-sm font-semibold text-foreground shadow-sm transition focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
      >
        {options.map((option) => (
          <option
            key={option.value}
            value={option.value}
            disabled={option.availability === "out-of-stock"}
          >
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function pricingLabel(category: ProductCategory, basis?: string) {
  if (basis === "cubic-meter") return "Cena / m³";
  if (category.id === "pelety" || category.id === "stipane-drevo") return "Cena / balení";
  if (category.id === "krajinky") return "Cena / balík";
  if (category.id === "drivi-na-paletach") return "Cena / paleta";
  return "Cena / ks";
}

function palletUnitLabel(quantity: number) {
  if (quantity === 1) return "paleta";
  if (Number.isInteger(quantity) && quantity >= 2 && quantity <= 4) return "palety";
  return "palet";
}

export function ProductDetailPage({ category }: { category: ProductCategory }) {
  const { addCatalogItem } = useCartActions();
  const visualizerRef = useRef<WoodVisualizerHandle>(null);
  const [mediaViewMode, setMediaViewMode] = useMediaViewMode(category.id);
  const [storagePreference, setStoragePreference] = useState<{
    key: string;
    value: TimberLayout | undefined;
  } | null>(null);
  const initialModeId = getDefaultModeId(category);
  const [modeId, setModeId] = useState<string | undefined>(initialModeId);
  const [selection, setSelection] = useState(() =>
    getDefaultTimberSelection(category, initialModeId),
  );
  const [quantity, setQuantity] = useState(
    () => TIMBER_DEFAULT_QUANTITIES[category.id] ?? category.quantityPolicy.min,
  );
  const saveConfiguration = (
    nextMode: string | undefined,
    nextSelection: Record<string, string>,
    nextQuantity: number,
  ) => {
    try {
      sessionStorage.setItem(
        `timber-configuration:${category.id}`,
        JSON.stringify({
          modeId: nextMode,
          selection: nextSelection,
          quantity: nextQuantity,
          updatedAt: Date.now(),
        }),
      );
    } catch {
      /* Storage may be unavailable. */
    }
  };

  useEffect(() => {
    const nextModeId = getDefaultModeId(category);
    let nextSelection = getDefaultTimberSelection(category, nextModeId);
    let nextMode = nextModeId;
    let nextQuantity = TIMBER_DEFAULT_QUANTITIES[category.id] ?? category.quantityPolicy.min;
    try {
      const saved = JSON.parse(
        sessionStorage.getItem(`timber-configuration:${category.id}`) ?? "null",
      );
      const age = Date.now() - saved?.updatedAt;
      if (
        saved &&
        Number.isFinite(age) &&
        age >= 0 &&
        age < 2 * 60 * 60 * 1000 &&
        (!category.modes || category.modes.some((mode) => mode.id === saved.modeId))
      ) {
        nextMode = saved.modeId;
        nextSelection = normalizeSelection(category, nextMode, saved.selection);
        const policy = getEffectiveQuantityPolicy(
          category,
          resolveProductVariant(category, nextMode, nextSelection),
        );
        if (Number.isFinite(saved.quantity))
          nextQuantity = Math.min(policy.max, Math.max(policy.min, saved.quantity));
      } else if (saved) {
        sessionStorage.removeItem(`timber-configuration:${category.id}`);
      }
    } catch {
      /* Use catalogue defaults when storage is unavailable. */
    }
    setModeId(nextMode);
    setSelection(nextSelection);
    setQuantity(nextQuantity);
  }, [category]);

  const selectorOptions = useMemo(
    () =>
      Object.fromEntries(
        category.selectors.map(({ key }) => {
          const options = getSelectionOptions(category, key, modeId, selection);
          if (key === "logLength") options.sort((a, b) => Number(a.value) - Number(b.value));
          return [key, options];
        }),
      ),
    [category, modeId, selection],
  );

  const variant = useMemo(
    () => resolveProductVariant(category, modeId, selection),
    [category, modeId, selection],
  );
  const quantityPolicy = getEffectiveQuantityPolicy(category, variant);
  const storageKey = category.id;
  const storageOption = storagePreference?.key === storageKey ? storagePreference.value : undefined;
  const previewRange = useMemo(
    () => ({
      min: quantityPolicy.min,
      max: Math.min(quantityPolicy.max, quantityPolicy.sliderMax),
      step: quantityPolicy.step,
    }),
    [quantityPolicy.max, quantityPolicy.min, quantityPolicy.sliderMax, quantityPolicy.step],
  );
  const quote = useMemo(
    () => (variant ? calculateVariantQuote(variant, quantity) : null),
    [quantity, variant],
  );
  const isUnavailable =
    Boolean(category.unavailableMessage) ||
    !variant ||
    variant.availability === "out-of-stock" ||
    !quote;
  const unitRate =
    quote && variant?.pricing?.basis === "linear-meter"
      ? quote.totalPrice / quote.quantity
      : variant?.pricing?.rate;
  const isBigBag = variant?.illustrationVariant === "firewood-bag";
  const priceUnit = isBigBag
    ? "PRMS"
    : variant?.pricing?.basis === "linear-meter"
      ? "ks"
      : variant?.pricing?.displayUnit;
  const isFirewoodPallet = category.id === "drivi-na-paletach";
  const isLooseFirewood = variant?.illustrationVariant === "firewood-loose";
  const isUnsortedVolume = variant ? isDirectVolumeVariant(variant) : false;
  const quantityUnitLabel = isUnsortedVolume
    ? "m³"
    : isFirewoodPallet
      ? palletUnitLabel(quantity)
      : isBigBag
        ? "PRMS"
        : isLooseFirewood
          ? "prms"
          : category.quantityUnitLabel;
  const quantityLabel = isUnsortedVolume
    ? "Objem netříděných prken"
    : isLooseFirewood || isBigBag
      ? "Množství dřeva"
      : category.quantityLabel;

  const selectionSummary = category.selectors
    .map((selector) => getSelectionLabel(category, selector.key, selection[selector.key] ?? ""))
    .filter(Boolean)
    .join(" · ");
  const activeModeLabel = category.modes?.find((mode) => mode.id === modeId)?.label;
  const configurationSummary = [activeModeLabel, selectionSummary].filter(Boolean).join(" | ");
  const fullSelectionSummary = [configurationSummary, `${quantity} ${quantityUnitLabel}`]
    .filter(Boolean)
    .join(" | ");

  const inquiryHref = useMemo(() => {
    const pricingLine = isUnavailable
      ? "Dostupnost: momentálně nenaskladněno"
      : quote && variant?.pricing && unitRate != null
        ? `Sazba: ${formatCurrency(unitRate)} / ${priceUnit}; celkem ${formatCurrency(quote.totalPrice)}`
        : "";
    const metricLine = quote?.totalVolumeM3
      ? `Objem: ${formatDecimal(quote.totalVolumeM3, 4)} m³`
      : "";
    const body = [
      "Dobrý den,",
      "",
      `mám zájem o produkt ${category.name}.`,
      `Konfigurace: ${fullSelectionSummary}`,
      pricingLine,
      metricLine,
      "",
      "Prosím o potvrzení dostupnosti, ceny a dopravy.",
      "",
      "Děkuji.",
    ]
      .filter((line) => line !== "")
      .join("\n");
    return `${COMPANY_EMAIL_HREF}?subject=${encodeURIComponent(`Poptávka: ${category.shortName}`)}&body=${encodeURIComponent(body)}`;
  }, [
    category.name,
    category.shortName,
    fullSelectionSummary,
    isUnavailable,
    quote,
    variant,
    unitRate,
    priceUnit,
  ]);

  const changeMode = (nextModeId: string) => {
    const nextSelection = getDefaultTimberSelection(category, nextModeId);
    const nextVariant = resolveProductVariant(category, nextModeId, nextSelection);
    const nextQuantityPolicy = getEffectiveQuantityPolicy(category, nextVariant);
    setModeId(nextModeId);
    setSelection(nextSelection);
    const nextQuantity =
      Boolean(nextVariant && isDirectVolumeVariant(nextVariant)) !==
      Boolean(variant && isDirectVolumeVariant(variant))
        ? nextModeId === "unsorted"
          ? 1
          : (TIMBER_DEFAULT_QUANTITIES[category.id] ?? nextQuantityPolicy.min)
        : Math.min(nextQuantityPolicy.max, Math.max(nextQuantityPolicy.min, quantity));
    setQuantity(nextQuantity);
    saveConfiguration(nextModeId, nextSelection, nextQuantity);
  };

  const changeSelection = (key: string, value: string) => {
    const nextSelection = normalizeSelection(category, modeId, { ...selection, [key]: value });
    const nextVariant = resolveProductVariant(category, modeId, nextSelection);
    const nextQuantityPolicy = getEffectiveQuantityPolicy(category, nextVariant);
    setSelection(nextSelection);
    const nextQuantity = Math.min(
      nextQuantityPolicy.max,
      Math.max(nextQuantityPolicy.min, quantity),
    );
    saveConfiguration(modeId, nextSelection, nextQuantity);
    setQuantity(nextQuantity);
  };

  const handleAddToCart = () => {
    if (isUnavailable || !variant?.pricing) return;
    addCatalogItem({
      productId: category.id,
      modeId,
      variantId: variant.id,
      title: getVariantTitle(category, variant),
      quantity,
      quantityUnitLabel,
      details: getVariantDetails(category, variant),
      availability: variant.availability,
      pricing: variant.pricing,
      dimensions: variant.dimensions,
    });
  };

  return (
    <SiteShell productDetail>
      <section
        data-beam-configurator
        className="relative overflow-x-clip border-b border-border bg-[linear-gradient(180deg,#f9f5ee_0%,#f3ede2_100%)]"
      >
        <picture aria-hidden className="absolute inset-0">
          <source media="(max-width: 639px)" srcSet="/images/woodpatern-768.webp" />
          <img
            src="/images/woodpatern.webp"
            alt=""
            width={1136}
            height={936}
            decoding="async"
            fetchPriority="low"
            className="size-full object-cover object-center opacity-20 blur-sm"
          />
        </picture>
        <div className="product-detail-layout relative mx-auto w-full min-w-0 max-w-7xl px-4 py-8 detail-desktop:h-[calc(100dvh-82px)] detail-desktop:pt-5 detail-desktop:pb-4">
          <ProductHeader
            title={category.name}
            description={
              category.sectionId === "rezivo"
                ? `Smrkové řezivo · ${category.subtitle}`
                : category.subtitle
            }
          />
          <div className="product-detail-columns">
            <div className="product-detail-media min-h-0 min-w-0">
              <PerformanceProfiler id="product-media">
                <WoodVisualizer
                  previewRef={visualizerRef}
                  categoryId={category.id}
                  imageSrc={category.imageSrc}
                  imageAlt={category.thumbnailAlt}
                  quantity={quantity}
                  quantityUnitLabel={quantityUnitLabel}
                  variant={variant}
                  previewRange={previewRange}
                  storageOption={storageOption}
                  mediaViewMode={mediaViewMode}
                  onMediaViewModeChange={setMediaViewMode}
                />
              </PerformanceProfiler>
            </div>
            <aside
              data-product-configurator
              data-product-category={category.id}
              data-timber-configurator={hasPhysicalTimberGeometry(variant) || undefined}
              className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden rounded-3xl border border-[#234A33]/12 bg-white shadow-[0_18px_50px_rgba(30,58,43,0.08)]"
            >
              <h2 className="product-configurator-title shrink-0 text-balance text-2xl font-black tracking-tight text-[#1E293B]">
                Nastavte si sestavu
              </h2>

              <div className="product-detail-options">
                <section className="product-configurator-group" aria-label="Parametry">
                  <div className="product-configurator-group-content">
                    {category.modes && (
                      <div
                        role="group"
                        aria-label="Typ prken"
                        className="grid grid-cols-2 gap-2 rounded-2xl bg-[#F6F4EE] p-1.5"
                      >
                        {category.modes.map((mode) => (
                          <button
                            key={mode.id}
                            type="button"
                            aria-pressed={mode.id === modeId}
                            onClick={() => changeMode(mode.id)}
                            className={`rounded-xl px-3 py-2.5 text-sm font-bold transition ${
                              mode.id === modeId
                                ? "bg-[#234A33] text-white shadow-sm"
                                : "text-[#1E293B]/70 hover:bg-white"
                            }`}
                          >
                            {mode.label}
                          </button>
                        ))}
                      </div>
                    )}

                    {category.id === "prkna" && (
                      <div className="product-detail-thickness rounded-2xl border border-border bg-[#F6F4EE] px-4 py-3">
                        <div className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                          Tloušťka
                        </div>
                        <div className="mt-1 text-base font-black text-[#1E293B]">25 mm</div>
                      </div>
                    )}

                    <div
                      className={`product-detail-selectors grid gap-4 ${category.selectors.length > 1 ? "sm:grid-cols-2" : ""}`}
                    >
                      {category.selectors.map((selector) => (
                        <ProductSelect
                          key={selector.key}
                          value={selection[selector.key] ?? ""}
                          onChange={(value) => changeSelection(selector.key, value)}
                          options={selectorOptions[selector.key] ?? []}
                          label={selector.label}
                        />
                      ))}
                    </div>
                  </div>
                </section>

                <section className="product-configurator-group" aria-label="Množství">
                  <PerformanceProfiler id="product-quantity-control">
                    <QuantitySelector
                      quantity={quantity}
                      onChange={(nextQuantity) => {
                        setQuantity(nextQuantity);
                        saveConfiguration(modeId, selection, nextQuantity);
                      }}
                      onPreviewChange={(nextQuantity) =>
                        visualizerRef.current?.previewQuantity(nextQuantity)
                      }
                      min={quantityPolicy.min}
                      max={quantityPolicy.max}
                      step={quantityPolicy.step}
                      sliderMax={quantityPolicy.sliderMax}
                      label={quantityLabel}
                      unitLabel={quantityUnitLabel}
                    />
                  </PerformanceProfiler>
                </section>
                {mediaViewMode === "visualization" &&
                  variant &&
                  hasPhysicalTimberGeometry(variant) && (
                    <TimberStorageControl
                      variant={variant}
                      quantity={quantity}
                      preferred={storageOption}
                      onChange={(value) => setStoragePreference({ key: storageKey, value })}
                    />
                  )}

                <section
                  data-product-pricing
                  className="product-configurator-group"
                  aria-label="Souhrn"
                >
                  <div className="product-detail-pricing flex flex-col gap-3">
                    <div className="product-detail-rate flex items-center justify-between gap-4 rounded-[1.75rem] border border-[#234A33]/10 bg-[#F6F4EE] px-5 py-4">
                      <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                        {isLooseFirewood || isBigBag
                          ? `Cena / ${priceUnit}`
                          : pricingLabel(category, variant?.pricing?.basis)}
                      </div>
                      <div className="whitespace-nowrap text-xl font-black tracking-tight text-[color:var(--timber)] tabular-nums">
                        {unitRate != null ? formatCurrency(unitRate) : "—"}
                      </div>
                    </div>

                    {isUnavailable && (
                      <div
                        role="status"
                        className="product-detail-summary rounded-[1.75rem] border border-amber-300 bg-amber-50 p-5"
                      >
                        <div className="text-sm font-black text-amber-900">
                          {category.unavailableMessage ?? "Momentálně nenaskladněno"}
                        </div>
                        <p className="mt-1 text-sm leading-6 text-amber-900/75">
                          Dostupnost ověříme poptávkou.
                        </p>
                      </div>
                    )}
                  </div>
                </section>
              </div>

              <footer className="product-conversion-block">
                <div className="product-conversion-price">
                  <span>Celkem</span>
                  <strong aria-live="polite">
                    {quote ? formatCurrency(quote.totalPrice) : "Cena na dotaz"}
                  </strong>
                </div>
                <div className="product-detail-actions grid shrink-0 gap-3 sm:grid-cols-2">
                  <Button
                    type="button"
                    onClick={handleAddToCart}
                    disabled={isUnavailable}
                    aria-label={isUnavailable ? "Nenaskladněno" : category.ctaLabel}
                    className="h-12 w-full rounded-2xl bg-[#1e3a2b] text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    {!isUnavailable && <ShoppingCart data-icon="inline-start" />}
                    {isUnavailable ? "Nenaskladněno" : "Přidat do košíku"}
                  </Button>
                  <Button
                    asChild
                    variant="outline"
                    className="h-12 w-full rounded-2xl border-[#A86D38]/30 bg-[#FCFAF5] text-sm font-bold text-[#A86D38]"
                  >
                    <a href={inquiryHref}>
                      <Mail data-icon="inline-start" />
                      Poslat poptávku
                    </a>
                  </Button>
                </div>
              </footer>
            </aside>
          </div>
        </div>
      </section>
    </SiteShell>
  );
}
