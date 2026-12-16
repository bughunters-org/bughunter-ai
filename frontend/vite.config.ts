import fs from 'fs';
import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Explicit allowlist of public frontend environment variables.
 * Never expose private backend secrets (e.g. SUPABASE_SECRET_KEY) here.
 */
const ALLOWED_PUBLIC_ENV_KEYS = [
  'VITE_SUPABASE_URL',
  'VITE_SUPABASE_ANON_KEY',
  'VITE_API_URL',
  'VITE_API_BASE_URL',
] as const;

function parseEnvFile(filePath: string): Record<string, string> {
  if (!fs.existsSync(filePath)) return {};
  const content = fs.readFileSync(filePath, 'utf8');
  const parsed: Record<string, string> = {};

  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;

    const eqIdx = line.indexOf('=');
    if (eqIdx <= 0) continue;

    const key = line.slice(0, eqIdx).trim();
    let value = line.slice(eqIdx + 1).trim();

    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    parsed[key] = value;
  }

  return parsed;
}

export default defineConfig(({ mode }) => {
  const backendFrontendEnvPath = path.resolve(__dirname, '../backend/.env.frontend');
  const centralizedFrontendEnv = parseEnvFile(backendFrontendEnvPath);
  const localViteEnv = loadEnv(mode, __dirname, 'VITE_');

  const definePublicEnv: Record<string, string> = {};
  for (const key of ALLOWED_PUBLIC_ENV_KEYS) {
    // Hosting-provider / shell env vars take precedence during deployment,
    // followed by centralized `backend/.env.frontend`, then local Vite env.
    const value = process.env[key] ?? centralizedFrontendEnv[key] ?? localViteEnv[key] ?? '';
    definePublicEnv[`import.meta.env.${key}`] = JSON.stringify(value);
  }

  return {
    plugins: [react()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    define: definePublicEnv,
  };
});
