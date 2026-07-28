import { App, TFile } from "obsidian";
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
	if (!cache?.frontmatter) return;

	const current = cache.frontmatter as FrontmatterRecord;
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
