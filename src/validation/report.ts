import { FileValidationResult, IssueKind } from "../types";

function toWikiLink(filePath: string): string {
	const target = filePath.replace(/\.md$/i, "");
	// Obsidian cannot link paths containing brackets; show them unlinked instead
	// of emitting a link that silently breaks.
	if (target.includes("[") || target.includes("]")) return `\`${filePath}\``;
	return `[[${target.replace(/\|/g, "\\|")}]]`;
}

function formatGeneratedAt(date: Date): string {
	const y = date.getFullYear();
	const m = String(date.getMonth() + 1).padStart(2, "0");
	const d = String(date.getDate()).padStart(2, "0");
	const hh = String(date.getHours()).padStart(2, "0");
	const mm = String(date.getMinutes()).padStart(2, "0");
	return `${y}-${m}-${d} ${hh}:${mm}`;
}

interface IssueGroup {
	kind: IssueKind;
	field: string;
	value?: string;
	paths: string[];
}

const KIND_LABELS: Record<IssueKind, string> = {
	"missing-required": "Missing required field",
	"invalid-enum": "Invalid value",
	"invalid-date": "Invalid date format",
	"possible-typo": "Possible field-name typo",
};

const MAX_LINKS = 20;

function groupIssues(results: FileValidationResult[]): IssueGroup[] {
	const groups = new Map<string, IssueGroup>();

	for (const result of results) {
		for (const issue of result.issues) {
			const key = `${issue.kind}\u0000${issue.field}\u0000${issue.value ?? ""}`;
			const existing = groups.get(key);
			if (existing) {
				existing.paths.push(result.filePath);
				continue;
			}
			groups.set(key, {
				kind: issue.kind,
				field: issue.field,
				value: issue.value,
				paths: [result.filePath],
			});
		}
	}

	return [...groups.values()].sort((a, b) => b.paths.length - a.paths.length);
}

function groupHeading(group: IssueGroup): string {
	const label = KIND_LABELS[group.kind];
	if (group.kind === "missing-required") return `${label}: ${group.field}`;
	if (group.kind === "possible-typo") return `${label}: ${group.field} → ${group.value}`;
	if (group.value !== undefined) return `${label} for ${group.field}: "${group.value}"`;
	return `${label}: ${group.field}`;
}

export function generateReport(results: FileValidationResult[]): string {
	const groups = groupIssues(results);
	const withIssues = results.filter((result) => result.issues.length > 0);
	const clean = results.length - withIssues.length;
	const issueCount = results.reduce((sum, result) => sum + result.issues.length, 0);

	const lines: string[] = [];

	// Statistics live in frontmatter so users can chart them with Dataview.
	lines.push("---");
	lines.push("fb-report: true");
	lines.push(`generated: ${formatGeneratedAt(new Date())}`);
	lines.push(`checked: ${results.length}`);
	lines.push(`issues: ${issueCount}`);
	lines.push(`clean: ${clean}`);
	lines.push("---");
	lines.push("");
	lines.push("# Metadata Health Report");
	lines.push("");
	lines.push(`**Checked (convention notes):** ${results.length} file(s)`);
	lines.push(`**With issues:** ${withIssues.length} file(s)`);
	lines.push(`**Clean:** ${clean} file(s)`);
	lines.push("");
	lines.push("Only notes with core convention fields (type / domain / status / source) are checked.");
	lines.push(
		"`created` / `updated` are required only when those tracking options are enabled in settings."
	);
	lines.push("");

	if (groups.length === 0) {
		lines.push("All checked files have valid metadata.");
		lines.push("");
		return lines.join("\n");
	}

	for (const group of groups) {
		lines.push(`## ${groupHeading(group)} (${group.paths.length})`);
		lines.push("");
		lines.push(group.paths.slice(0, MAX_LINKS).map(toWikiLink).join(" · "));
		if (group.paths.length > MAX_LINKS) {
			lines.push("");
			lines.push(`… and ${group.paths.length - MAX_LINKS} more.`);
		}
		lines.push("");
	}

	if (clean > 0) {
		lines.push("---");
		lines.push("");
		lines.push(`**Clean files:** ${clean} file(s) match the convention.`);
		lines.push("");
	}

	return lines.join("\n");
}
