import { privatePageSeo } from "@/lib/seo";
import { createFileRoute } from "@tanstack/react-router";
import { OrderFlowPage } from "@/components/order-flow-page";

export const Route = createFileRoute("/poptavka-pergoly")({
  head: () =>
    privatePageSeo(
      "/poptavka-pergoly",
      "Poptávka pergoly | DIPISTAV",
      "Odešlete poptávku dřevěné pergoly na míru z pily DIPISTAV. Ozveme se s potvrzením specifikace, ceny a termínu.",
    ),
  component: () => <OrderFlowPage flow="pergola_inquiry" />,
});
