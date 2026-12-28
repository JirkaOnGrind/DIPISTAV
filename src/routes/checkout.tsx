import { privatePageSeo } from "@/lib/seo";
import { createFileRoute } from "@tanstack/react-router";
import { OrderFlowPage } from "@/components/order-flow-page";

export const Route = createFileRoute("/checkout")({
  head: () =>
    privatePageSeo(
      "/checkout",
      "Dokončení objednávky | DIPISTAV",
      "Dokončete objednávku stavebního řeziva DIPISTAV. Platba probíhá při převzetí, zálohy předem nevybíráme.",
    ),
  component: () => <OrderFlowPage flow="order" />,
});
