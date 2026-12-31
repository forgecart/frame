import type { NextConfig } from "next";

const config: NextConfig = {
  // The packages of this repository are used as they are written, without a build of their own.
  transpilePackages: ["@frame/data", "@frame/ui"],
  // Without these two `next dev` writes orders for coding agents into AGENTS.md, also into one that exists.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default config;
