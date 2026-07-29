/**
 * Offline smoke tests for pure plugin logic (no Obsidian runtime).
 * Run: node scripts/smoke-test.mjs
 */
import assert from "assert";
import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");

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

// --- mirror pure helpers from src (kept in sync for smoke) ---
function formatDate(date) {
	const y = date.getFullYear();
	const m = String(date.getMonth() + 1).padStart(2, "0");
	const d = String(date.getDate()).padStart(2, "0");
	return `${y}-${m}-${d}`;
}

const CONVENTION_FIELDS = ["type", "domain", "status", "source"];
const CORE_REQUIRED = ["type", "status", "source"];
const DATE_FIELDS = ["created", "updated"];
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const HEALTH_REPORT_PATH = "Metadata Health Report.md";

function getRequiredFields(settings) {
	const fields = [...CORE_REQUIRED];
	if (settings.enableCreated) fields.push("created");
	if (settings.enableUpdated) fields.push("updated");
	return fields;
}

function validateRequired(frontmatter, settings) {
	const issues = [];
	for (const field of getRequiredFields(settings)) {
		if (frontmatter[field] === undefined || frontmatter[field] === null) {
			issues.push({
				field,
				severity: "warning",
				message: `Missing required field: ${field}`,
			});
		}
	}
	return issues;
}

function validateEnum(frontmatter, settings) {
	const issues = [];
	if (!frontmatter) return issues;
	const optional = new Set(["domain"]);
	const vocabMap = {
		type: settings.typeVocabulary,
		status: settings.statusVocabulary,
		source: settings.sourceVocabulary,
		domain: settings.domainVocabulary,
	};
	for (const [field, vocab] of Object.entries(vocabMap)) {
		if (!vocab || vocab.length === 0) continue;
		const value = frontmatter[field];
		if (value === undefined || value === null) continue;
		const strValue = String(value).trim();
		if (optional.has(field) && strValue === "") continue;
		const allowed = vocab.map((e) => e.value);
		if (!allowed.includes(strValue)) {
			issues.push({ field, severity: "warning", message: `Invalid value for ${field}` });
		}
	}
	return issues;
}

function validateDate(frontmatter) {
	const issues = [];
	if (!frontmatter) return issues;
	for (const field of DATE_FIELDS) {
		const value = frontmatter[field];
		if (value === undefined || value === null) continue;
		if (!DATE_REGEX.test(String(value))) {
			issues.push({ field, severity: "warning", message: `Invalid date: ${field}` });
		}
	}
	return issues;
}

function toWikiLink(filePath) {
	return `[[${filePath.replace(/\.md$/i, "")}]]`;
}

function generateReport(results) {
	const lines = ["# Metadata Health Report", ""];
	const withIssues = results.filter((r) => r.issues.length > 0);
	lines.push(`**Checked:** ${results.length} file(s)`);
	if (withIssues.length === 0) {
		lines.push("All checked files have valid metadata.");
		return lines.join("\n");
	}
	for (const r of withIssues) {
		lines.push(`## ${toWikiLink(r.filePath)}`);
	}
	return lines.join("\n");
}

function isHealthReportFile(path) {
	return path === HEALTH_REPORT_PATH;
}

const settings = {
	enableCreated: true,
	enableUpdated: true,
	typeVocabulary: [{ value: "note" }, { value: "project" }],
	statusVocabulary: [{ value: "active" }],
	sourceVocabulary: [{ value: "personal" }],
	domainVocabulary: [
		{ value: "work" },
		{ value: "study" },
		{ value: "life" },
		{ value: "project" },
		{ value: "reference" },
	],
};

console.log("Smoke tests\n");

test("formatDate is YYYY-MM-DD", () => {
	const s = formatDate(new Date(2026, 6, 28)); // month 0-based → July
	assert.strictEqual(s, "2026-07-28");
});

test("only core convention fields bring a note in scope", () => {
	function isConventionNote(fm) {
		if (!fm) return false;
		return CONVENTION_FIELDS.some((f) => fm[f] !== undefined && fm[f] !== null);
	}
	assert.strictEqual(isConventionNote(null), false);
	assert.strictEqual(isConventionNote({ tags: ["a"] }), false);
	assert.strictEqual(isConventionNote({ created: "2026-01-01" }), false);
	assert.strictEqual(isConventionNote({ type: "note" }), true);
	assert.strictEqual(isConventionNote({ domain: "" }), true);
	assert.strictEqual(isConventionNote({ status: "active" }), true);
	assert.strictEqual(isConventionNote({ source: "personal" }), true);
});

test("partial frontmatter → missing required (dates on)", () => {
	const issues = validateRequired({ type: "note" }, { enableCreated: true, enableUpdated: true });
	assert.ok(issues.some((i) => i.field === "status"));
	assert.ok(issues.some((i) => i.field === "source"));
	assert.ok(issues.some((i) => i.field === "created"));
	assert.ok(issues.some((i) => i.field === "updated"));
});

test("dates not required when tracking off", () => {
	const issues = validateRequired(
		{ type: "note", status: "active", source: "personal" },
		{ enableCreated: false, enableUpdated: false }
	);
	assert.strictEqual(issues.length, 0);
	assert.ok(!getRequiredFields({ enableCreated: false, enableUpdated: false }).includes("created"));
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
	const s = { ...settings, domainVocabulary: [] };
	const issues = validateEnum({ domain: "anything" }, s);
	assert.strictEqual(issues.filter((i) => i.field === "domain").length, 0);
});

test("empty / blank domain is not enum-checked", () => {
	for (const v of ["", "  ", null, undefined]) {
		const fm = v === undefined ? {} : { domain: v };
		if (v === undefined) {
			assert.strictEqual(validateEnum({}, settings).filter((i) => i.field === "domain").length, 0);
		} else if (v === null) {
			assert.strictEqual(validateEnum({ domain: null }, settings).filter((i) => i.field === "domain").length, 0);
		} else {
			assert.strictEqual(validateEnum({ domain: v }, settings).filter((i) => i.field === "domain").length, 0);
		}
	}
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

test("report uses wikilinks", () => {
	const report = generateReport([
		{ filePath: "folder/note.md", issues: [{ field: "type", severity: "warning", message: "x" }] },
	]);
	assert.ok(report.includes("[[folder/note]]"));
	assert.ok(report.includes("# Metadata Health Report"));
});

test("health report path excluded", () => {
	assert.strictEqual(isHealthReportFile(HEALTH_REPORT_PATH), true);
	assert.strictEqual(isHealthReportFile("Other.md"), false);
});

test("manifest version is 1.0.1", () => {
	const m = JSON.parse(readFileSync(join(root, "manifest.json"), "utf8"));
	assert.strictEqual(m.version, "1.0.1");
	assert.strictEqual(m.id, "frontmatter-bootstrap");
	assert.strictEqual(m.author, "Joe");
});

test("main.js build exists and is non-trivial", () => {
	const js = readFileSync(join(root, "main.js"), "utf8");
	assert.ok(js.length > 1000);
	assert.ok(js.includes("Metadata Health Report") || js.includes("HEALTH_REPORT") || js.includes("frontmatter"));
	assert.ok(js.includes("hasUserFrontmatter") || js.includes("position") || js.includes("frontmatter"));
});

test("main.js includes generic domains", () => {
	const js = readFileSync(join(root, "main.js"), "utf8");
	assert.ok(js.includes("work"));
	assert.ok(js.includes("study"));
	assert.ok(js.includes("reference"));
	assert.ok(!js.includes("bigdata"));
	assert.ok(!js.includes("aigc"));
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
