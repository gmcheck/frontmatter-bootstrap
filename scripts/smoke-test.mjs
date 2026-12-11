/**
 * Offline smoke tests.
 *
 * The tested modules are bundled from `src/` at run time and imported directly,
 * so a behaviour change in the implementation actually fails these tests.
 * Run: node scripts/smoke-test.mjs
 */
import assert from "node:assert";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { readFileSync } from "node:fs";
import { build } from "esbuild";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");

const outDir = await mkdtemp(join(tmpdir(), "fb-smoke-"));
const outfile = join(outDir, "modules.mjs");

await build({
	entryPoints: [join(__dirname, "smoke-entry.ts")],
	bundle: true,
	format: "esm",
	platform: "node",
	target: "node18",
	logLevel: "silent",
	outfile,
});

const m = await import(pathToFileURL(outfile).href);
await rm(outDir, { recursive: true, force: true });

const {
	formatDate,
	generateTemplate,
	isConventionNote,
	getRequiredFields,
	validateRequired,
	validateEnum,
	validateDate,
	validateUnknown,
	generateReport,
	stripFrontMatter,
	hashContent,
	buildCensus,
	HEALTH_REPORT_PATH,
} = m;

let failed = 0;
function test(name, fn) {
	try {
		fn();
		console.log(`  PASS  ${name}`);
	} catch (e) {
		failed++;
		console.error(`  FAIL  ${name}`);
		console.error(`        ${e.message}`);
	}
}

const settings = {
	defaultType: "note",
	defaultStatus: "active",
	defaultSource: "personal",
	enableCreated: true,
	enableUpdated: true,
	autoUpdateModifiedDate: true,
	updateOnBodyChangeOnly: true,
	customTemplate: "",
	typeVocabulary: [
		{ value: "note", description: "" },
		{ value: "project", description: "" },
	],
	statusVocabulary: [{ value: "active", description: "" }],
	sourceVocabulary: [{ value: "personal", description: "" }],
	domainVocabulary: [
		{ value: "work", description: "" },
		{ value: "study", description: "" },
		{ value: "life", description: "" },
		{ value: "project", description: "" },
		{ value: "reference", description: "" },
	],
};

console.log("Smoke tests\n");

test("formatDate is YYYY-MM-DD", () => {
	assert.strictEqual(formatDate(new Date(2026, 6, 28)), "2026-07-28");
});

test("generateTemplate emits the four convention fields", () => {
	const fm = generateTemplate(settings);
	assert.strictEqual(fm.type, "note");
	assert.strictEqual(fm.status, "active");
	assert.strictEqual(fm.source, "personal");
	assert.strictEqual(fm.domain, "");
	assert.strictEqual(fm.created, formatDate(new Date()));
	assert.strictEqual(fm.updated, formatDate(new Date()));
});

test("generateTemplate drops dates when tracking is off", () => {
	const fm = generateTemplate({ ...settings, enableCreated: false, enableUpdated: false });
	assert.ok(!("created" in fm));
	assert.ok(!("updated" in fm));
});

test("custom template substitutes {{date}}", () => {
	const fm = generateTemplate({ ...settings, customTemplate: "type: project\nupdated: {{date}}" });
	assert.strictEqual(fm.type, "project");
	assert.strictEqual(fm.updated, formatDate(new Date()));
});

test("only core convention fields bring a note in scope", () => {
	assert.strictEqual(isConventionNote(null), false);
	assert.strictEqual(isConventionNote({}), false);
	assert.strictEqual(isConventionNote({ tags: ["a"] }), false);
	assert.strictEqual(isConventionNote({ created: "2026-01-01" }), false);
	assert.strictEqual(isConventionNote({ type: "note" }), true);
	assert.strictEqual(isConventionNote({ domain: "" }), true);
	assert.strictEqual(isConventionNote({ status: "active" }), true);
	assert.strictEqual(isConventionNote({ source: "personal" }), true);
});

test("partial frontmatter → missing required (dates on)", () => {
	const issues = validateRequired({ type: "note" }, settings);
	assert.ok(issues.some((i) => i.field === "status"));
	assert.ok(issues.some((i) => i.field === "source"));
	assert.ok(issues.some((i) => i.field === "created"));
	assert.ok(issues.some((i) => i.field === "updated"));
});

test("dates not required when tracking off", () => {
	const off = { ...settings, enableCreated: false, enableUpdated: false };
	const issues = validateRequired({ type: "note", status: "active", source: "personal" }, off);
	assert.strictEqual(issues.length, 0);
	assert.ok(!getRequiredFields(off).includes("created"));
	assert.ok(!getRequiredFields(off).includes("updated"));
});

test("valid enum passes", () => {
	const issues = validateEnum({ type: "note", status: "active", domain: "work" }, settings);
	assert.strictEqual(issues.length, 0);
});

test("invalid enum warns", () => {
	const issues = validateEnum({ type: "zzz" }, settings);
	assert.ok(issues.some((i) => i.field === "type"));
});

test("empty domain vocab skips domain check", () => {
	const issues = validateEnum({ domain: "anything" }, { ...settings, domainVocabulary: [] });
	assert.strictEqual(issues.filter((i) => i.field === "domain").length, 0);
});

test("empty / blank domain is not enum-checked", () => {
	for (const value of ["", "   ", null]) {
		const issues = validateEnum({ domain: value }, settings);
		assert.strictEqual(issues.filter((i) => i.field === "domain").length, 0);
	}
	assert.strictEqual(validateEnum({}, settings).length, 0);
});

test("non-empty invalid domain is enum-checked", () => {
	const issues = validateEnum({ domain: "not-in-vocab" }, settings);
	assert.ok(issues.some((i) => i.field === "domain"));
});

test("invalid date warns", () => {
	const issues = validateDate({ created: "2026/07/28", updated: "2026-07-28" });
	assert.strictEqual(issues.length, 1);
	assert.strictEqual(issues[0].field, "created");
});

test("field-name typos are reported", () => {
	const issues = validateUnknown({ statu: "active", typ: "note", unrelated: "x" });
	assert.deepStrictEqual(
		issues.map((i) => i.field).sort(),
		["statu", "typ"]
	);
});

test("stripFrontMatter removes the YAML block", () => {
	assert.strictEqual(stripFrontMatter("---\ntype: note\n---\nBody"), "Body");
	assert.strictEqual(stripFrontMatter("---\ntype: note\n---\n"), "");
});

test("stripFrontMatter leaves plain notes untouched", () => {
	assert.strictEqual(stripFrontMatter("# Title\n\ntext"), "# Title\n\ntext");
	assert.strictEqual(stripFrontMatter(""), "");
});

test("hashContent is stable and detects body edits", () => {
	const a = hashContent("same body");
	assert.strictEqual(a, hashContent("same body"));
	assert.notStrictEqual(a, hashContent("same body!"));
});

test("report groups issues by kind and lists wikilinks", () => {
	const report = generateReport([
		{
			filePath: "folder/note.md",
			issues: [
				{ field: "source", severity: "warning", kind: "missing-required", message: "x" },
			],
		},
		{
			filePath: "other.md",
			issues: [
				{ field: "source", severity: "warning", kind: "missing-required", message: "x" },
			],
		},
	]);
	assert.ok(report.includes("[[folder/note]]"));
	assert.ok(report.includes("[[other]]"));
	assert.ok(report.includes("# Metadata Health Report"));
	assert.ok(report.includes("## Missing required field: source (2)"));
	assert.ok(report.includes("checked: 2"));
});

test("report keeps distinct invalid values in separate groups", () => {
	const report = generateReport([
		{
			filePath: "a.md",
			issues: [
				{ field: "status", severity: "warning", kind: "invalid-enum", value: "wip", message: "x" },
			],
		},
		{
			filePath: "b.md",
			issues: [
				{ field: "status", severity: "warning", kind: "invalid-enum", value: "done", message: "x" },
			],
		},
	]);
	assert.ok(report.includes('Invalid value for status: "wip" (1)'));
	assert.ok(report.includes('Invalid value for status: "done" (1)'));
});

test("census counts values per convention field", () => {
	const census = buildCensus([
		{ path: "a.md", frontmatter: { status: "active", domain: "work" } },
		{ path: "b.md", frontmatter: { status: "active", domain: "" } },
		{ path: "c.md", frontmatter: { status: "wip" } },
		{ path: "d.md", frontmatter: null },
	]);
	assert.strictEqual(census.status.get("active").count, 2);
	assert.strictEqual(census.status.get("wip").count, 1);
	assert.strictEqual(census.domain.get("work").count, 1);
	assert.strictEqual(census.domain.has(""), false);
	assert.strictEqual(census.type.size, 0);
});

test("health report path is a vault-root markdown file", () => {
	assert.strictEqual(HEALTH_REPORT_PATH, "Metadata Health Report.md");
});

test("manifest, package and versions agree", () => {
	const manifest = JSON.parse(readFileSync(join(root, "manifest.json"), "utf8"));
	const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
	const versions = JSON.parse(readFileSync(join(root, "versions.json"), "utf8"));
	assert.strictEqual(manifest.id, "frontmatter-bootstrap");
	assert.strictEqual(manifest.version, pkg.version);
	assert.ok(manifest.minAppVersion, "minAppVersion is required");
	assert.ok(versions[manifest.version], "versions.json must map the current version");
});

test("release assets present", () => {
	for (const f of ["main.js", "manifest.json", "styles.css"]) {
		readFileSync(join(root, f));
	}
});

console.log("");
if (failed) {
	console.error(`${failed} test(s) failed`);
	process.exit(1);
}
console.log("All smoke tests passed");
