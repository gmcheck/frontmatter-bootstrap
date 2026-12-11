import type { App, TFile } from "obsidian";
import { formatDate } from "./template";

type FrontmatterRecord = Record<string, unknown>;

export async function insertFrontMatter(
	app: App,
	file: TFile,
	data: Record<string, unknown>
): Promise<void> {
	await app.fileManager.processFrontMatter(file, (fm) => {
		const record = fm as FrontmatterRecord;
		for (const [key, value] of Object.entries(data)) {
			if (record[key] === undefined) {
				record[key] = value;
			}
		}
	});
}

export async function updateModifiedDate(app: App, file: TFile): Promise<void> {
	const cache = app.metadataCache.getFileCache(file);
	const current = cache?.frontmatter;
	if (!current) return;
	if (current.updated === undefined) return;

	const today = formatDate(new Date());
	if (current.updated === today) return;

	await app.fileManager.processFrontMatter(file, (fm) => {
		const record = fm as FrontmatterRecord;
		if (record.updated !== undefined) {
			record.updated = today;
		}
	});
}

export function hasFrontMatter(app: App, file: TFile): boolean {
	const cache = app.metadataCache.getFileCache(file);
	return cache !== null && cache.frontmatter !== undefined && cache.frontmatter !== null;
}

export async function isFileEmpty(app: App, file: TFile): Promise<boolean> {
	const content = await app.vault.read(file);
	return content.trim() === "";
}

/** Strip a leading YAML frontmatter block so only the note body remains. */
export function stripFrontMatter(content: string): string {
	if (!content.startsWith("---")) return content;
	const close = content.indexOf("\n---", 3);
	if (close === -1) return content;
	const lineEnd = content.indexOf("\n", close + 4);
	return lineEnd === -1 ? "" : content.slice(lineEnd + 1);
}

/** FNV-1a hash of the body; used to detect real content edits. */
export function hashContent(content: string): string {
	let hash = 0x811c9dc5;
	for (let i = 0; i < content.length; i++) {
		hash ^= content.charCodeAt(i);
		hash = Math.imul(hash, 0x01000193);
	}
	return (hash >>> 0).toString(16);
}
