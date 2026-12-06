import { build } from "esbuild";
import { cpSync, rmSync, mkdirSync } from "node:fs";

rmSync("dist", { recursive: true, force: true });
mkdirSync("dist");
cpSync("static", "dist", { recursive: true });

const common = { bundle: true, target: "chrome116", logLevel: "info", minify: false };
await build({ ...common, entryPoints: ["src/background.js"], outfile: "dist/background.js", format: "esm" });
await build({ ...common, entryPoints: ["src/extract.js"], outfile: "dist/extract.js", format: "iife", globalName: "FrameLensPage" });
await build({ ...common, entryPoints: ["src/dataset-store.js"], outfile: "dist/dataset-store.js", format: "iife", globalName: "FrameLensDataset" });
