import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

export const getRouter = () => {
  let initialRender = true;

  const router = createRouter({
    routeTree,
    trailingSlash: "always",
    // The server's inline script already restores the initial position.
    // Repeating it after hydration overrides scrolling and input focus in the meantime.
    scrollRestoration: () => typeof window === "undefined" || !initialRender,
    defaultPreloadStaleTime: 0,
  });

  router.subscribe("onRendered", () => {
    initialRender = false;
  });

  return router;
};
