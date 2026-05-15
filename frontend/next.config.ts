import type { NextConfig } from "next";
import { proxy } from "./src/proxy";

const nextConfig: NextConfig = {
  reactCompiler: true,
  proxy,
};

export default nextConfig;
