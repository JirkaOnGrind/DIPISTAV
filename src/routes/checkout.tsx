import { privatePageSeo } from "@/lib/seo";
import { createFileRoute } from "@tanstack/react-router";
import { OrderFlowPage } from "@/components/order-flow-page";

export const Route = createFileRoute("/checkout")({
  head: () =>
    privatePageSeo(
      "/checkout",
      "Dokončení objednávky | DIPISTAV",
      "Dokončete objednávku stavebního řeziva DIPISTAV a zvolte dopravu nebo osobní odběr.",
    ),
  component: () => <OrderFlowPage flow="order" />,
});
