import "dotenv/config";

export interface Config {
  port: number;
  pageAccessToken: string;
  verifyToken: string;
  appSecret: string;
  graphApiVersion: string;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const missing = ["PAGE_ACCESS_TOKEN", "VERIFY_TOKEN", "APP_SECRET"].filter((k) => !env[k]);
  if (missing.length) {
    throw new Error(`Thiếu biến môi trường: ${missing.join(", ")} (xem .env.example)`);
  }
  return {
    port: Number(env.PORT ?? 3000),
    pageAccessToken: env.PAGE_ACCESS_TOKEN!,
    verifyToken: env.VERIFY_TOKEN!,
    appSecret: env.APP_SECRET!,
    graphApiVersion: env.GRAPH_API_VERSION ?? "v26.0",
  };
}
