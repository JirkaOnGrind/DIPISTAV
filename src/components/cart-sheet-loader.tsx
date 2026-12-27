import { lazy, Suspense, useEffect, useState } from "react";
import { useCart } from "@/lib/cart";

const loadCartSheet = () =>
  import("@/components/cart-sheet").then((module) => ({ default: module.CartSheet }));
const LazyCartSheet = lazy(loadCartSheet);

export function preloadCartSheet() {
  void loadCartSheet();
}

export function CartSheetLoader() {
  const { isOpen } = useCart();
  const [hasOpened, setHasOpened] = useState(false);

  useEffect(() => {
    if (isOpen) setHasOpened(true);
  }, [isOpen]);

  if (!isOpen && !hasOpened) return null;
  return (
    <Suspense fallback={null}>
      <LazyCartSheet />
    </Suspense>
  );
}
