import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Pin the workspace root to this project so a stray lockfile in a parent
  // directory doesn't get inferred as the root.
  turbopack: {
    root: __dirname,
  },
  async redirects() {
    // The food database is the add-food screen, and recipes are no longer shown. Single
    // segments only: recipe photos under /recipes/<folder>/ still appear in old entries.
    return [
      { source: "/nutrition/library", destination: "/nutrition/add", permanent: false },
      { source: "/recipes", destination: "/nutrition", permanent: false },
      { source: "/recipes/:id", destination: "/nutrition", permanent: false },
    ];
  },
  images: {
    // Exercise + food + recipe media are served through next/image; lock the
    // optimizer endpoint to those folders (Next 16 localPatterns guardrail).
    localPatterns: [
      {
        pathname: "/exercises/**",
        search: "",
      },
      {
        pathname: "/food/**",
        search: "",
      },
      {
        pathname: "/recipes/**",
        search: "",
      },
    ],
  },
};

export default nextConfig;
