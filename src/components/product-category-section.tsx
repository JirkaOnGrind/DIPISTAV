import { Link } from "@tanstack/react-router";
import { ArrowRight, PackageX } from "lucide-react";
import { Card } from "@/components/ui/card";
import { type ProductCategorySection as ProductCategorySectionConfig } from "@/lib/product-catalog";

function CategoryCard({
  id,
  imageSrc,
  imageAlt,
  title,
  subtitle,
  unavailableMessage,
  eager,
}: {
  id: string;
  imageSrc: string;
  imageAlt: string;
  title: string;
  subtitle: string;
  unavailableMessage?: string;
  eager: boolean;
}) {
  const isTimberThumbnail = imageSrc.includes("/timber-storage/");
  const imageWidth = 384;
  const imageHeight = isTimberThumbnail ? 240 : 384;

  const content = (
    <>
      <div
        className={`relative flex h-36 items-center justify-center rounded-[1.25rem] p-4 sm:h-44 ${unavailableMessage ? "bg-stone-100" : "bg-[linear-gradient(180deg,#f8f4eb_0%,#f0e7d8_100%)]"}`}
      >
        <img
          data-category-image
          src={imageSrc}
          width={imageWidth}
          height={imageHeight}
          alt={imageAlt}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          draggable={false}
          className={`max-h-full w-auto select-none object-contain transition duration-300 ${unavailableMessage ? "grayscale opacity-50" : "group-hover:scale-[1.03]"}`}
        />
      </div>

      <div className="mt-4 flex flex-1 flex-col">
        <div
          className={`text-lg font-black tracking-tight ${unavailableMessage ? "text-stone-500" : "text-[#234A33]"}`}
        >
          {title}
        </div>
        <p className="product-selling-copy mt-1 text-sm leading-6 text-muted-foreground">
          {subtitle}
        </p>
        <div
          className={`mt-4 inline-flex items-center gap-2 text-sm font-bold ${unavailableMessage ? "text-stone-500" : "text-[#A86D38]"}`}
        >
          {unavailableMessage ? (
            <>
              <PackageX className="h-4 w-4 shrink-0" />
              {unavailableMessage}
            </>
          ) : (
            <>
              Nakoupit
              <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" />
            </>
          )}
        </div>
      </div>
    </>
  );

  return (
    <Card
      className={`group h-full rounded-[1.75rem] border border-border bg-white shadow-sm transition ${unavailableMessage ? "bg-stone-50/60" : "hover:-translate-y-1 hover:border-[#A86D38]/40 hover:shadow-lg"}`}
    >
      {unavailableMessage ? (
        <div className="flex h-full flex-col p-4 sm:p-5">{content}</div>
      ) : (
        <Link
          to="/category/$id/"
          params={{ id }}
          search={{ model: undefined }}
          className="flex h-full flex-col p-4 sm:p-5"
          preload="intent"
        >
          {content}
        </Link>
      )}
    </Card>
  );
}

export function ProductCategorySection({ section }: { section: ProductCategorySectionConfig }) {
  return (
    <section id={section.anchorId} className="scroll-mt-24">
      <div className="mb-6">
        <h2 className="text-2xl font-black tracking-tight text-[#1E293B] sm:text-3xl">
          {section.title}
        </h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
          {section.description}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {section.categories.map((category, index) => (
          <CategoryCard
            key={category.id}
            id={category.id}
            imageSrc={category.imageSrc}
            imageAlt={category.thumbnailAlt}
            title={category.name}
            subtitle={category.subtitle}
            unavailableMessage={category.unavailableMessage}
            eager={index === 0 && section.id === "rezivo"}
          />
        ))}
      </div>
    </section>
  );
}
