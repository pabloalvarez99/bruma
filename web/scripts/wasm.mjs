// Builds the model for the browser and puts it where Vite serves static files.
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../..", import.meta.url));
// Without the names of its functions, which only a debugger reads: 2.7 kB of a first visit on slow 3G.
execFileSync("cargo", ["build", "--locked", "--release", "--config", "profile.release.strip=true", "-p", "bruma-bindings", "--target", "wasm32-unknown-unknown"],
  { cwd: root, stdio: "inherit", env: { CARGO_BUILD_JOBS: "3", ...process.env } });
const target = process.env.CARGO_TARGET_DIR ?? join(root, "target");
mkdirSync(join(root, "web/public"), { recursive: true });
copyFileSync(join(target, "wasm32-unknown-unknown/release/bruma_bindings.wasm"), join(root, "web/public/bruma.wasm"));
