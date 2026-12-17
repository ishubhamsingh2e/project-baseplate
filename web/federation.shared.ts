export const shared = Object.fromEntries(
  [
    "react",
    "react-dom",
    "react-router",
    "@tanstack/react-query",
    "nuqs",
    "@platform/web-sdk",
    "@platform/ui",
  ].map((n) => [n, { singleton: true }]),
);
