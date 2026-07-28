import { App, TFile, TFolder } from "obsidian";
import {
	PluginSettings,
	FileValidationResult,
	HEALTH_REPORT_PATH,
	CONVENTION_FIELDS,
} from "../types";
import { validateRequired } from "./validators/required";
import { validateEnum } from "./validators/enum";
import { validateDate } from "./validators/date";
import { validateUnknown } from "./validators/unknown";

export function isHealthReportFile(file: TFile): boolean {
	return file.path === HEALTH_REPORT_PATH;
}

/**
 * True when frontmatter uses core convention fields
 * (type / domain / status / source). Dates are not opt-in markers.
 * Pure tags/aliases-only notes are out of scope.
 */
export function isConventionNote(frontmatter: Record<string, unknown> | null | undefined): boolean {
	if (!frontmatter) return false;
	return CONVENTION_FIELDS.some(
		(field) => frontmatter[field] !== undefined && frontmatter[field] !== null
	);
}

/**
 * Validate a note that opted into the convention.
 * Returns null when out of scope (no convention fields).
 */
export async function validateFile(
	app: App,
	file: TFile,
	settings: PluginSettings
): Promise<FileValidationResult | null> {
	const cache = app.metadataCache.getFileCache(file);
	const frontmatter = cache?.frontmatter
		? (cache.frontmatter as unknown as Record<string, unknown>)
		: null;

	if (!isConventionNote(frontmatter)) {
		return null;
	}

	const issues: FileValidationResult["issues"] = [];

	issues.push(...validateRequired(frontmatter!, settings));
	issues.push(...validateEnum(frontmatter, settings));
	issues.push(...validateDate(frontmatter));
	issues.push(...validateUnknown(frontmatter));

	return {
		filePath: file.path,
		issues,
	};
}

export async function validateCurrentNote(
	app: App,
	settings: PluginSettings
): Promise<FileValidationResult[]> {
	const activeFile = app.workspace.getActiveFile();
	if (!activeFile || activeFile.extension !== "md") return [];
	if (isHealthReportFile(activeFile)) return [];

	const result = await validateFile(app, activeFile, settings);
	return result ? [result] : [];
}

export async function validateFolder(
	app: App,
	settings: PluginSettings,
	folder: TFolder
): Promise<FileValidationResult[]> {
	const results: FileValidationResult[] = [];

	const files = collectMarkdownFiles(folder);
	for (const file of files) {
		if (isHealthReportFile(file)) continue;
		const result = await validateFile(app, file, settings);
		if (result) results.push(result);
	}

	return results;
}

export async function validateVault(
	app: App,
	settings: PluginSettings
): Promise<FileValidationResult[]> {
	const results: FileValidationResult[] = [];

	const files = app.vault.getMarkdownFiles();
	for (const file of files) {
		if (isHealthReportFile(file)) continue;
		const result = await validateFile(app, file, settings);
		if (result) results.push(result);
	}

	return results;
}

function collectMarkdownFiles(folder: TFolder): TFile[] {
	const files: TFile[] = [];

	for (const child of folder.children) {
		if (child instanceof TFile && child.extension === "md") {
			files.push(child);
		} else if (child instanceof TFolder) {
			files.push(...collectMarkdownFiles(child));
		}
	}

	return files;
}
