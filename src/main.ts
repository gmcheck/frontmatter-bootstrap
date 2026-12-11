import { Plugin, TFile, FuzzySuggestModal, Notice, App } from "obsidian";
import {
	PluginSettings,
	DEFAULT_SETTINGS,
	ValidationScope,
	VocabEntry,
	DEFAULT_TYPE_VOCABULARY,
	DEFAULT_STATUS_VOCABULARY,
	DEFAULT_SOURCE_VOCABULARY,
	DEFAULT_DOMAIN_VOCABULARY,
	HEALTH_REPORT_PATH,
	CONVENTION_FIELDS,
} from "./types";
import { generateTemplate } from "./template";
import { ConfirmModal, VocabProposalModal } from "./suggest";
import type { VocabProposal } from "./suggest";
import { buildCensus, collectNotes } from "./census";
import type { Census } from "./census";
import {
	insertFrontMatter,
	updateModifiedDate,
	hasFrontMatter,
	isFileEmpty,
	hashContent,
	stripFrontMatter,
} from "./metadata";
import { validateCurrentNote, validateFolder, validateVault } from "./validation/engine";
import { generateReport } from "./validation/report";
import { FrontmatterBootstrapSettingTab } from "./settings";

interface LegacySettings {
	customDomains?: string[];
	domainVocabulary?: Array<VocabEntry | string>;
}

class ScopeSuggestModal extends FuzzySuggestModal<string> {
	private onChoose: (scope: ValidationScope) => void;

	constructor(app: App, onChoose: (scope: ValidationScope) => void) {
		super(app);
		this.onChoose = onChoose;
		this.setPlaceholder("Select validation scope...");
	}

	getItems(): string[] {
		return ["Current note", "Current folder", "Entire vault"];
	}

	getItemText(item: string): string {
		return item;
	}

	onChooseItem(item: string, _evt: MouseEvent | KeyboardEvent): void {
		const scopeMap: Record<string, ValidationScope> = {
			"Current note": "current",
			"Current folder": "folder",
			"Entire vault": "vault",
		};
		this.onChoose(scopeMap[item]);
	}
}

export default class FrontmatterBootstrapPlugin extends Plugin {
	settings: PluginSettings = structuredClone(DEFAULT_SETTINGS);
	private pendingUpdates: Set<string> = new Set();
	private updateTimers: Map<string, number> = new Map();
	private bodyHashes: Map<string, string> = new Map();
	private loaded = false;
	private usageCensus: Census | null = null;
	private usageCensusAt: string | null = null;

	/** Cached census when available, otherwise a single metadata-cache pass. */
	private census(): Census {
		if (this.usageCensus) return this.usageCensus;
		return buildCensus(collectNotes(this.app, (path) => path === HEALTH_REPORT_PATH));
	}

	getUsageCensus(): Census | null {
		return this.usageCensus;
	}

	getUsageCensusAt(): string | null {
		return this.usageCensusAt;
	}

	countValueUsage(field: string, value: string): number {
		return this.census()[field]?.get(value)?.count ?? 0;
	}

	/** Manual, user-triggered scan. Never runs on its own. */
	async scanVocabularyUsage(): Promise<void> {
		this.usageCensus = buildCensus(
			collectNotes(this.app, (path) => path === HEALTH_REPORT_PATH)
		);
		const now = new Date();
		const hh = String(now.getHours()).padStart(2, "0");
		const mm = String(now.getMinutes()).padStart(2, "0");
		this.usageCensusAt = `${hh}:${mm}`;
	}

	confirm(message: string, confirmText: string): Promise<boolean> {
		return new Promise((resolve) => {
			new ConfirmModal(this.app, message, confirmText, (ok) => resolve(ok)).open();
		});
	}

	/**
	 * Offers values found in the vault that the convention does not list yet.
	 * Adding one only edits the vocabulary — no note is ever modified.
	 */
	private async reviewVocabularyProposals(): Promise<void> {
		await this.scanVocabularyUsage();
		const census = this.usageCensus;
		if (!census) return;

		const proposals: VocabProposal[] = [];
		for (const field of CONVENTION_FIELDS) {
			const allowed = new Set(this.vocabularyFor(field).map((entry) => entry.value));
			const bucket = census[field];
			if (!bucket) continue;
			for (const [value, usage] of bucket) {
				if (!allowed.has(value)) {
					proposals.push({ field, value, count: usage.count });
				}
			}
		}

		if (proposals.length === 0) {
			new Notice("No out-of-vocabulary values found.");
			return;
		}

		proposals.sort((a, b) => b.count - a.count);

		new VocabProposalModal(this.app, proposals, (selected) => {
			void (async () => {
				let added = 0;
				for (const proposal of selected) {
					const vocab = this.vocabularyFor(proposal.field);
					if (vocab.some((entry) => entry.value === proposal.value)) continue;
					vocab.push({ value: proposal.value, description: "" });
					added++;
				}
				if (added > 0) {
					await this.saveSettings();
					new Notice(`Added ${added} value(s) to the vocabulary.`);
				}
			})();
		}).open();
	}

	async onload() {
		await this.loadSettings();
		this.loaded = true;

		this.addSettingTab(new FrontmatterBootstrapSettingTab(this.app, this));

		// Vault events fire for every existing file during vault load; defer registration
		// until the workspace is ready so startup does not rewrite empty notes.
		this.app.workspace.onLayoutReady(() => {
			if (!this.loaded) return;

			this.registerEvent(
				this.app.vault.on("create", (file) => {
					if (!this.loaded) return;
					void (async () => {
						if (!(file instanceof TFile)) return;
						if (file.extension !== "md") return;

						const empty = await isFileEmpty(this.app, file);
						if (!empty) return;

						if (hasFrontMatter(this.app, file)) return;

						const templateData = generateTemplate(this.settings);
						await insertFrontMatter(this.app, file, templateData);
					})();
				})
			);

			this.registerEvent(
				this.app.vault.on("modify", (file) => {
					if (!this.settings.autoUpdateModifiedDate) return;
					if (!(file instanceof TFile)) return;
					if (file.extension !== "md") return;

					const path = file.path;
					if (this.pendingUpdates.has(path)) return;

					this.pendingUpdates.add(path);

					const timer = window.setTimeout(() => {
						void (async () => {
							this.pendingUpdates.delete(path);
							this.updateTimers.delete(path);

							if (!this.loaded) return;
							if (!hasFrontMatter(this.app, file)) return;

							if (this.settings.updateOnBodyChangeOnly) {
								const content = await this.app.vault.read(file);
								const bodyHash = hashContent(stripFrontMatter(content));
								const previous = this.bodyHashes.get(path);
								this.bodyHashes.set(path, bodyHash);
								if (previous !== undefined && previous === bodyHash) return;
							}

							await updateModifiedDate(this.app, file);
						})();
					}, 500);
					this.updateTimers.set(path, timer);
				})
			);
		});

		this.addCommand({
			id: "check-metadata-health",
			name: "Check metadata health",
			callback: () => {
				const modal = new ScopeSuggestModal(this.app, (scope) => {
					void this.runValidation(scope);
				});
				modal.open();
			},
		});

		this.addCommand({
			id: "review-vocabulary-proposals",
			name: "Review vocabulary proposals",
			callback: () => {
				void this.reviewVocabularyProposals();
			},
		});
	}

	private vocabularyFor(field: string): VocabEntry[] {
		switch (field) {
			case "type":
				return this.settings.typeVocabulary;
			case "status":
				return this.settings.statusVocabulary;
			case "source":
				return this.settings.sourceVocabulary;
			case "domain":
				return this.settings.domainVocabulary;
			default:
				return [];
		}
	}

	onunload() {
		this.loaded = false;
		for (const timer of this.updateTimers.values()) {
			window.clearTimeout(timer);
		}
		this.updateTimers.clear();
		this.pendingUpdates.clear();
		this.bodyHashes.clear();
	}

	async loadSettings() {
		const data = (await this.loadData()) as (Partial<PluginSettings> & LegacySettings) | null;
		const raw = data ?? {};
		let needsSave = false;

		/** Missing key → caller falls back to defaults. Explicit empty array is preserved. */
		const normalizeVocab = (value: unknown): VocabEntry[] | null => {
			if (!Array.isArray(value)) return null;
			const entries: VocabEntry[] = [];
			for (const item of value) {
				if (typeof item === "string") {
					needsSave = true;
					entries.push({ value: item, description: "" });
					continue;
				}
				if (item && typeof item === "object") {
					const entry = item as Partial<VocabEntry>;
					entries.push({
						value: typeof entry.value === "string" ? entry.value : "",
						description: typeof entry.description === "string" ? entry.description : "",
					});
				}
			}
			return entries;
		};

		// Legacy shape: customDomains: string[] → domainVocabulary
		let domainSource: unknown = raw.domainVocabulary;
		if (
			domainSource === undefined &&
			Array.isArray(raw.customDomains) &&
			raw.customDomains.length > 0
		) {
			domainSource = raw.customDomains;
			needsSave = true;
		}

		this.settings = {
			defaultType: raw.defaultType ?? DEFAULT_SETTINGS.defaultType,
			defaultStatus: raw.defaultStatus ?? DEFAULT_SETTINGS.defaultStatus,
			defaultSource: raw.defaultSource ?? DEFAULT_SETTINGS.defaultSource,
			enableCreated: raw.enableCreated ?? DEFAULT_SETTINGS.enableCreated,
			enableUpdated: raw.enableUpdated ?? DEFAULT_SETTINGS.enableUpdated,
			autoUpdateModifiedDate:
				raw.autoUpdateModifiedDate ?? DEFAULT_SETTINGS.autoUpdateModifiedDate,
			updateOnBodyChangeOnly:
				raw.updateOnBodyChangeOnly ?? DEFAULT_SETTINGS.updateOnBodyChangeOnly,
			customTemplate: raw.customTemplate ?? DEFAULT_SETTINGS.customTemplate,
			typeVocabulary:
				normalizeVocab(raw.typeVocabulary) ?? structuredClone(DEFAULT_TYPE_VOCABULARY),
			statusVocabulary:
				normalizeVocab(raw.statusVocabulary) ?? structuredClone(DEFAULT_STATUS_VOCABULARY),
			sourceVocabulary:
				normalizeVocab(raw.sourceVocabulary) ?? structuredClone(DEFAULT_SOURCE_VOCABULARY),
			domainVocabulary:
				normalizeVocab(domainSource) ?? structuredClone(DEFAULT_DOMAIN_VOCABULARY),
		};

		if (needsSave) {
			await this.saveSettings();
		}
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}

	private async runValidation(scope: ValidationScope): Promise<void> {
		let results;

		switch (scope) {
			case "current": {
				const activeFile = this.app.workspace.getActiveFile();
				if (!activeFile || activeFile.extension !== "md") {
					new Notice("No active markdown file to validate.");
					return;
				}
				results = await validateCurrentNote(this.app, this.settings);
				if (results.length === 0) {
					new Notice(
						"Active note is outside convention (no type/domain/status/source) — skipped."
					);
					return;
				}
				break;
			}
			case "folder": {
				const activeFile = this.app.workspace.getActiveFile();
				if (!activeFile) {
					new Notice("No active file. Cannot determine folder.");
					return;
				}
				const parent = activeFile.parent;
				if (!parent) {
					new Notice("Active file has no parent folder.");
					return;
				}
				results = await validateFolder(this.app, this.settings, parent);
				break;
			}
			case "vault":
				results = await validateVault(this.app, this.settings);
				break;
		}

		if (!results || results.length === 0) {
			new Notice("No convention notes found to validate (need type/domain/status/source).");
			return;
		}

		const report = generateReport(results);

		const existing = this.app.vault.getAbstractFileByPath(HEALTH_REPORT_PATH);
		if (existing instanceof TFile) {
			await this.app.vault.modify(existing, report);
		} else if (!existing) {
			await this.app.vault.create(HEALTH_REPORT_PATH, report);
		} else {
			new Notice("Cannot write health report: path exists but is not a file.");
			return;
		}

		const issueCount = results.reduce((sum, r) => sum + r.issues.length, 0);
		new Notice(
			`Health check complete: ${issueCount} issue(s) found in ${results.length} file(s).`
		);

		const file = this.app.vault.getAbstractFileByPath(HEALTH_REPORT_PATH);
		if (file instanceof TFile) {
			await this.app.workspace.getLeaf(false).openFile(file);
		}
	}
}
