import { FileValidationResult } from "../types";

function toWikiLink(filePath: string): string {
	const withoutExt = filePath.replace(/\.md$/i, "");
	return `[[${withoutExt}]]`;
}

function formatGeneratedAt(date: Date): string {
	const y = date.getFullYear();
	const m = String(date.getMonth() + 1).padStart(2, "0");
	const d = String(date.getDate()).padStart(2, "0");
	const hh = String(date.getHours()).padStart(2, "0");
	const mm = String(date.getMinutes()).padStart(2, "0");
	return `${y}-${m}-${d} ${hh}:${mm}`;
}

export function generateReport(results: FileValidationResult[]): string {
	const lines: string[] = [];

	lines.push("# Metadata Health Report");
	lines.push("");
	lines.push(`Generated: ${formatGeneratedAt(new Date())}`);
	lines.push("");

	const resultsWithIssues = results.filter((r) => r.issues.length > 0);
	const cleanFiles = results.filter((r) => r.issues.length === 0);

	lines.push(`**Checked (convention notes):** ${results.length} file(s)`);
	lines.push(`**With issues:** ${resultsWithIssues.length} file(s)`);
	lines.push(`**Clean:** ${cleanFiles.length} file(s)`);
	lines.push("");
	lines.push("Only notes with core convention fields (type / domain / status / source) are checked.");
	lines.push("`created` / `updated` are required only when those tracking options are enabled in settings.");
	lines.push("Notes with no frontmatter, or only tags/aliases/etc., are skipped.");
	lines.push("");

	if (resultsWithIssues.length === 0) {
		lines.push("All checked files have valid metadata.");
		lines.push("");
		return lines.join("\n");
	}

	for (const result of resultsWithIssues) {
		lines.push("---");
		lines.push("");
		lines.push(`## ${toWikiLink(result.filePath)}`);
		lines.push("");

		const warnings = result.issues.filter((i) => i.severity === "warning");
		const infos = result.issues.filter((i) => i.severity === "info");

		if (warnings.length > 0) {
			lines.push("**Warnings:**");
			lines.push("");
			for (let i = 0; i < warnings.length; i++) {
				lines.push(`${i + 1}. ${warnings[i].message}`);
			}
			lines.push("");
		}

		if (infos.length > 0) {
			lines.push("**Info:**");
			lines.push("");
			for (let i = 0; i < infos.length; i++) {
				lines.push(`${i + 1}. ${infos[i].message}`);
			}
			lines.push("");
		}
	}

	lines.push("---");
	lines.push("");

	return lines.join("\n");
}
