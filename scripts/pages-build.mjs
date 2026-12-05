// Build statico per GitHub Pages: base path del repository e URL dei servizi Neon.
// Le variabili Neon vengono lette da .env.local (generato da `neon deploy`).
import { execSync } from "node:child_process";
import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";

const envFile = ".env.local";
const env = {};
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, "utf8").split("\n")) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (match) env[match[1]] = match[2].replace(/^"|"$/g, "");
  }
}

const branchId = process.env.NEON_BRANCH_ID || env.NEON_BRANCH_ID;
const hostSuffix = process.env.NEON_FUNCTION_HOST_SUFFIX || env.NEON_FUNCTION_HOST_SUFFIX;
const authUrl = process.env.VITE_NEON_AUTH_URL || env.NEON_AUTH_BASE_URL;
const apiUrl =
  process.env.VITE_API_URL ||
  (branchId && hostSuffix ? `https://${branchId}-api${hostSuffix}` : undefined);
const base = process.env.PAGES_BASE || "/ProgettoInformatica1/";

if (!apiUrl || !authUrl) {
  throw new Error("URL di Functions o Neon Auth mancante: esegui prima `neon deploy`.");
}

console.log(`→ build con base ${base} e API ${apiUrl}`);
execSync("npm run build", {
  stdio: "inherit",
  env: { ...process.env, VITE_BASE: base, VITE_API_URL: apiUrl, VITE_NEON_AUTH_URL: authUrl },
});

// GitHub Pages non gestisce il routing SPA: 404.html è una copia della shell.
copyFileSync("dist/index.html", "dist/404.html");
writeFileSync("dist/.nojekyll", "");
console.log("✓ dist pronta per GitHub Pages (404.html + .nojekyll)");
