import { Plugin, TFile, FuzzySuggestModal, Notice, EventRef, App } from "obsidian";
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
} from "./types";
import { generateTemplate } from "./template";
import { insertFrontMatter, updateModifiedDate, hasFrontMatter, isFileEmpty } from "./metadata";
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
	settings: PluginSettings = DEFAULT_SETTINGS;
	private createEventRef: EventRef | null = null;
	private modifyEventRef: EventRef | null = null;
	private pendingUpdates: Set<string> = new Set();

	async onload() {
		await this.loadSettings();

		this.addSettingTab(new FrontmatterBootstrapSettingTab(this.app, this));

		this.createEventRef = this.app.vault.on("create", (file) => {
			void (async () => {
				if (!(file instanceof TFile)) return;
				if (file.extension !== "md") return;

				const empty = await isFileEmpty(this.app, file);
				if (!empty) return;

				if (hasFrontMatter(this.app, file)) return;

				const templateData = generateTemplate(this.settings);
				await insertFrontMatter(this.app, file, templateData);
			})();
		});

		this.modifyEventRef = this.app.vault.on("modify", (file) => {
			if (!this.settings.autoUpdateModifiedDate) return;
			if (!(file instanceof TFile)) return;
			if (file.extension !== "md") return;

			const path = file.path;
			if (this.pendingUpdates.has(path)) return;

			this.pendingUpdates.add(path);

			window.setTimeout(() => {
				void (async () => {
					this.pendingUpdates.delete(path);

					if (!hasFrontMatter(this.app, file)) return;

					await updateModifiedDate(this.app, file);
				})();
			}, 500);
		});

		this.registerEvent(this.createEventRef);
		this.registerEvent(this.modifyEventRef);

		this.addCommand({
			id: "metadata-health-check",
			name: "Metadata health check",
			callback: () => {
				const modal = new ScopeSuggestModal(this.app, (scope) => {
					void this.runValidation(scope);
				});
				modal.open();
			},
		});
	}

	onunload() {
		this.pendingUpdates.clear();
	}

	async loadSettings() {
		const data = (await this.loadData()) as LegacySettings & Partial<PluginSettings> | null;
		this.settings = {
			...DEFAULT_SETTINGS,
			...(data ?? {}),
		};

		let migrated = false;
		const legacy = this.settings as PluginSettings & LegacySettings;

		if (legacy.customDomains && this.settings.domainVocabulary.length === 0) {
			this.settings.domainVocabulary = legacy.customDomains.map((d) => ({
				value: d,
				description: "",
			}));
			delete legacy.customDomains;
			migrated = true;
		}

		const rawDomainVocab = this.settings.domainVocabulary as Array<VocabEntry | string>;
		if (rawDomainVocab.length > 0 && typeof rawDomainVocab[0] === "string") {
			this.settings.domainVocabulary = rawDomainVocab.map((d) => {
				if (typeof d === "string") {
					return { value: d, description: "" };
				}
				return { value: d.value, description: d.description || "" };
			});
			migrated = true;
		} else if (rawDomainVocab.length === 0 && DEFAULT_DOMAIN_VOCABULARY.length > 0) {
			this.settings.domainVocabulary = [...DEFAULT_DOMAIN_VOCABULARY];
			migrated = true;
		}

		if (!this.settings.typeVocabulary || this.settings.typeVocabulary.length === 0) {
			this.settings.typeVocabulary = [...DEFAULT_TYPE_VOCABULARY];
			migrated = true;
		}
		if (!this.settings.statusVocabulary || this.settings.statusVocabulary.length === 0) {
			this.settings.statusVocabulary = [...DEFAULT_STATUS_VOCABULARY];
			migrated = true;
		}
		if (!this.settings.sourceVocabulary || this.settings.sourceVocabulary.length === 0) {
			this.settings.sourceVocabulary = [...DEFAULT_SOURCE_VOCABULARY];
			migrated = true;
		}

		if (migrated) {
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
