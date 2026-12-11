import type { App } from "obsidian";
import { CONVENTION_FIELDS } from "./types";

export interface ValueUsage {
	count: number;
	paths: string[];
}

/** Convention field → value → usage. */
export type Census = Record<string, Map<string, ValueUsage>>;

export interface CensusNote {
	path: string;
	frontmatter: Record<string, unknown> | null;
}

function isScalar(value: unknown): boolean {
	return typeof value === "string" || typeof value === "number" || typeof value === "boolean";
}

/** Counts every value actually used per convention field. Pure. */
export function buildCensus(notes: CensusNote[]): Census {
	const census: Census = {};
	for (const field of CONVENTION_FIELDS) {
		census[field] = new Map<string, ValueUsage>();
	}

	for (const note of notes) {
		const frontmatter = note.frontmatter;
		if (!frontmatter) continue;

		for (const field of CONVENTION_FIELDS) {
			const raw = frontmatter[field];
			if (!isScalar(raw)) continue;

			const value = String(raw).trim();
			if (value === "") continue;

			const bucket = census[field];
			const existing = bucket.get(value);
			if (existing) {
				existing.count++;
				existing.paths.push(note.path);
			} else {
				bucket.set(value, { count: 1, paths: [note.path] });
			}
		}
	}

	return census;
}

/**
 * Reads frontmatter straight from the metadata cache — no file IO, so a full
 * vault pass stays cheap even on large vaults.
 */
export function collectNotes(app: App, shouldSkip?: (path: string) => boolean): CensusNote[] {
	const notes: CensusNote[] = [];
	for (const file of app.vault.getMarkdownFiles()) {
		if (shouldSkip && shouldSkip(file.path)) continue;
		const cache = app.metadataCache.getFileCache(file);
		notes.push({
			path: file.path,
			frontmatter: (cache?.frontmatter ?? null) as Record<string, unknown> | null,
		});
	}
	return notes;
}
