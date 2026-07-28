import { readFileSync, existsSync, mkdirSync } from "fs";
import { resolve, join, relative } from "path";
import { execSync } from "child_process";

const root = resolve(import.meta.dirname, "..");
const manifestPath = join(root, "manifest.json");

const manifest = JSON.parse(readFileSync(manifestPath, "utf-8"));
const version = manifest.version;
const pluginId = manifest.id;

const zipsDir = join(root, "zips");
if (!existsSync(zipsDir)) {
	mkdirSync(zipsDir, { recursive: true });
}

const zipFileName = `${pluginId}-${version}.zip`;
const zipFilePath = join(zipsDir, zipFileName);

// Files that must be packaged for an Obsidian plugin release
const files = ["main.js", "manifest.json", "styles.css"].filter((f) =>
	existsSync(join(root, f))
);

if (files.length === 0) {
	console.error("No files to package. Run `npm run build` first.");
	process.exit(1);
}

// Use Compress-Archive with relative paths (run from root) so the zip
// contains files at the top level, not nested under absolute path.
const relativePaths = files.map((f) => `'${f}'`).join(",");
const cmd = `powershell -NoProfile -NonInteractive -Command "Compress-Archive -Path ${relativePaths} -DestinationPath '${relative(root, zipFilePath) || zipFilePath}' -Force"`;

console.log(`Packaging ${files.length} file(s) into ${zipFileName}...`);
console.log(`  Files: ${files.join(", ")}`);

try {
	execSync(cmd, { stdio: "inherit", cwd: root });
	console.log(`\nDeploy complete: ${zipFilePath}`);
} catch (err) {
	console.error("Failed to create zip:", err.message);
	process.exit(1);
}
