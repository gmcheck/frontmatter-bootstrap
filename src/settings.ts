import { App, PluginSettingTab, Setting } from "obsidian";
import { VocabEntry, DEFAULT_SETTINGS, PluginSettings } from "./types";
import type FrontmatterBootstrapPlugin from "./main";

type VocabKey = "typeVocabulary" | "statusVocabulary" | "sourceVocabulary" | "domainVocabulary";
type DefaultKey = "defaultType" | "defaultStatus" | "defaultSource";

interface VocabFieldConfig {
	label: string;
	field: "type" | "status" | "source" | "domain";
	description: string;
	vocabKey: VocabKey;
	hasDefault: boolean;
	defaultKey?: DefaultKey;
}

const VOCAB_FIELDS: VocabFieldConfig[] = [
	{
		label: "Type",
		field: "type",
		description: "Defines the structural role of a note.",
		vocabKey: "typeVocabulary",
		hasDefault: true,
		defaultKey: "defaultType",
	},
	{
		label: "Status",
		field: "status",
		description: "Represents lifecycle state.",
		vocabKey: "statusVocabulary",
		hasDefault: true,
		defaultKey: "defaultStatus",
	},
	{
		label: "Source",
		field: "source",
		description: "Represents content origin.",
		vocabKey: "sourceVocabulary",
		hasDefault: true,
		defaultKey: "defaultSource",
	},
	{
		label: "Domains",
		field: "domain",
		description: "Knowledge domains used for classification.",
		vocabKey: "domainVocabulary",
		hasDefault: false,
	},
];

function setDefaultSetting(
	settings: PluginSettings,
	key: DefaultKey,
	value: string
): void {
	settings[key] = value;
}

export class FrontmatterBootstrapSettingTab extends PluginSettingTab {
	plugin: FrontmatterBootstrapPlugin;

	constructor(app: App, plugin: FrontmatterBootstrapPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();

		this.renderNotesBehaviorSection(containerEl);
		this.renderFieldSchemasSection(containerEl);
		this.renderTemplateSection(containerEl);
		this.renderAdvancedSection(containerEl);
	}

	private renderNotesBehaviorSection(containerEl: HTMLElement): void {
		const section = containerEl.createDiv({ cls: "fb-section" });
		this.renderSectionHeader(
			section,
			"Notes behavior",
			"Controls when and how frontmatter is managed."
		);

		new Setting(section)
			.setName("Track created date")
			.setDesc("Insert the 'created' field when creating new notes")
			.addToggle((toggle) => {
				toggle.setValue(this.plugin.settings.enableCreated).onChange(async (v) => {
					this.plugin.settings.enableCreated = v;
					await this.plugin.saveSettings();
				});
			});

		new Setting(section)
			.setName("Track updated date")
			.setDesc("Insert the 'updated' field when creating new notes")
			.addToggle((toggle) => {
				toggle.setValue(this.plugin.settings.enableUpdated).onChange(async (v) => {
					this.plugin.settings.enableUpdated = v;
					await this.plugin.saveSettings();
				});
			});

		new Setting(section)
			.setName("Auto-update modified date on save")
			.setDesc("Automatically update the 'updated' field whenever the file is saved")
			.addToggle((toggle) => {
				toggle
					.setValue(this.plugin.settings.autoUpdateModifiedDate)
					.onChange(async (v) => {
						this.plugin.settings.autoUpdateModifiedDate = v;
						await this.plugin.saveSettings();
					});
			});

		new Setting(section)
			.setName("Only update 'updated' when the note body changes")
			.setDesc(
				"Frontmatter-only changes (sync, metadata edits) will not refresh the 'updated' field."
			)
			.addToggle((toggle) => {
				toggle
					.setValue(this.plugin.settings.updateOnBodyChangeOnly)
					.onChange(async (v) => {
						this.plugin.settings.updateOnBodyChangeOnly = v;
						await this.plugin.saveSettings();
					});
			});
	}

	private renderFieldSchemasSection(containerEl: HTMLElement): void {
		const section = containerEl.createDiv({ cls: "fb-section" });
		this.renderSectionHeader(
			section,
			"Field schemas",
			"Define the allowed values for each field. Click any value or description to edit inline."
		);

		for (const cfg of VOCAB_FIELDS) {
			this.renderVocabularySection(section, cfg);
		}

		const toolbar = section.createDiv({ cls: "fb-vocab-toolbar" });
		const scanBtn = toolbar.createEl("button", {
			text: "Scan vocabulary usage",
			cls: "fb-btn",
		});
		const scanStatus = toolbar.createSpan({ cls: "fb-vocab-scan-status" });
		const scannedAt = this.plugin.getUsageCensusAt();
		scanStatus.textContent = scannedAt
			? `Last scanned: ${scannedAt}`
			: "Usage counts not loaded yet. Scanning reads only the metadata cache.";
		scanBtn.addEventListener("click", () => {
			void (async () => {
				scanBtn.disabled = true;
				scanStatus.textContent = "Scanning...";
				await this.plugin.scanVocabularyUsage();
				this.display();
			})();
		});
	}

	private renderTemplateSection(containerEl: HTMLElement): void {
		const section = containerEl.createDiv({ cls: "fb-section" });
		this.renderSectionHeader(
			section,
			"Template",
			"Override the default frontmatter template. Leave empty to use the default template."
		);

		new Setting(section)
			.setName("Custom YAML template")
			.setDesc("Use {{date}} for YYYY-MM-DD. Format: key: value per line.")
			.setClass("fb-template-textarea")
			.addTextArea((text) => {
				text
					.setPlaceholder("type: note\nstatus: active\ncreated: {{date}}")
					.setValue(this.plugin.settings.customTemplate)
					.onChange(async (v) => {
						this.plugin.settings.customTemplate = v;
						await this.plugin.saveSettings();
					});
				text.inputEl.rows = 8;
				text.inputEl.cols = 50;
			});
	}

	private renderAdvancedSection(containerEl: HTMLElement): void {
		const section = containerEl.createDiv({ cls: "fb-section" });
		this.renderSectionHeader(
			section,
			"Advanced",
			"Maintenance operations. Proceed with caution."
		);

		const dangerZone = section.createDiv({ cls: "fb-danger-zone" });
		new Setting(dangerZone)
			.setName("Reset all settings")
			.setDesc("Restore all settings to their default values. This action cannot be undone.")
			.addButton((btn) => {
				let confirming = false;
				let confirmTimer: number | undefined;
				// Use theme warning class only — avoids APIs newer than minAppVersion.
				btn.setButtonText("Reset");
				btn.buttonEl.addClass("mod-warning");
				btn.onClick(async () => {
					if (!confirming) {
						confirming = true;
						btn.setButtonText("Click again to confirm");
						confirmTimer = window.setTimeout(() => {
							confirming = false;
							btn.setButtonText("Reset");
						}, 3000);
						return;
					}
					if (confirmTimer) window.clearTimeout(confirmTimer);
					confirming = false;
					btn.setButtonText("Reset");
					this.plugin.settings = structuredClone(DEFAULT_SETTINGS);
					await this.plugin.saveSettings();
					this.display();
				});
			});
	}

	private renderVocabularySection(containerEl: HTMLElement, cfg: VocabFieldConfig): void {
		const card = containerEl.createDiv({ cls: "fb-vocab-card" });

		const header = card.createDiv({ cls: "fb-vocab-header" });
		const titleArea = header.createDiv({ cls: "fb-vocab-title-area" });
		titleArea.createSpan({ text: cfg.label, cls: "fb-vocab-label" });
		titleArea.createSpan({ text: cfg.description, cls: "fb-vocab-desc" });

		const addBtn = header.createEl("button", { text: "+ add", cls: "fb-btn" });

		const listEl = card.createDiv({ cls: "fb-vocab-list" });
		const vocab = this.plugin.settings[cfg.vocabKey];

		this.renderVocabList(listEl, vocab, cfg);

		const addForm = card.createDiv({ cls: "fb-vocab-add-form fb-hidden" });

		const valueInput = addForm.createEl("input", {
			type: "text",
			placeholder: "Value",
			cls: "fb-input",
		});
		const descInput = addForm.createEl("input", {
			type: "text",
			placeholder: "Description (optional)",
			cls: "fb-input fb-input-flex",
		});
		const saveBtn = addForm.createEl("button", {
			text: "Save",
			cls: "fb-btn fb-btn-primary",
		});
		const cancelBtn = addForm.createEl("button", { text: "Cancel", cls: "fb-btn" });
		const errEl = addForm.createDiv({ cls: "fb-vocab-error" });

		const closeAddForm = () => {
			addForm.addClass("fb-hidden");
			addForm.removeClass("fb-flex");
			valueInput.value = "";
			descInput.value = "";
			errEl.textContent = "";
		};

		const openAddForm = () => {
			addForm.removeClass("fb-hidden");
			addForm.addClass("fb-flex");
			valueInput.focus();
		};

		const submitAdd = async () => {
			const val = valueInput.value.trim();
			const desc = descInput.value.trim();
			errEl.textContent = "";

			if (!val) {
				errEl.textContent = "Value cannot be empty.";
				return;
			}
			if (vocab.some((e) => e.value === val)) {
				errEl.textContent = `"${val}" already exists.`;
				return;
			}
			vocab.push({ value: val, description: desc });
			await this.plugin.saveSettings();
			closeAddForm();
			this.display();
		};

		addBtn.addEventListener("click", openAddForm);
		saveBtn.addEventListener("click", () => {
			void submitAdd();
		});
		cancelBtn.addEventListener("click", closeAddForm);

		valueInput.addEventListener("keydown", (e) => {
			if (e.key === "Enter") {
				e.preventDefault();
				void submitAdd();
			}
			if (e.key === "Escape") {
				closeAddForm();
			}
		});
		descInput.addEventListener("keydown", (e) => {
			if (e.key === "Enter") {
				e.preventDefault();
				void submitAdd();
			}
			if (e.key === "Escape") {
				closeAddForm();
			}
		});

		if (cfg.hasDefault && cfg.defaultKey) {
			const defaultKey = cfg.defaultKey;
			new Setting(card)
				.setName(`Default ${cfg.label.toLowerCase()}`)
				.setDesc("Selected value is applied when inserting frontmatter on new notes.")
				.addDropdown((dropdown) => {
					dropdown.addOption("", "— select —");
					for (const entry of vocab) {
						dropdown.addOption(entry.value, entry.value);
					}
					dropdown
						.setValue(this.plugin.settings[defaultKey] || "")
						.onChange(async (v) => {
							setDefaultSetting(this.plugin.settings, defaultKey, v);
							await this.plugin.saveSettings();
						});
				});
		}
	}

	private renderVocabList(
		listEl: HTMLElement,
		vocab: VocabEntry[],
		cfg: VocabFieldConfig
	): void {
		listEl.empty();

		if (vocab.length === 0) {
			const empty = listEl.createDiv({ cls: "fb-vocab-empty" });
			empty.textContent = `No ${cfg.label.toLowerCase()} entries yet. Click "+ add" to create one.`;
			return;
		}

		for (const entry of vocab) {
			this.renderVocabRow(listEl, entry, cfg);
		}
	}

	private renderVocabRow(
		listEl: HTMLElement,
		entry: VocabEntry,
		cfg: VocabFieldConfig
	): void {
		const row = listEl.createDiv({ cls: "fb-vocab-row" });

		const valueEl = row.createSpan({ text: entry.value, cls: "fb-vocab-value" });
		valueEl.setAttribute("role", "button");
		valueEl.setAttribute("tabindex", "0");
		valueEl.setAttribute("aria-label", `Edit value ${entry.value}`);

		const descEl = row.createSpan({
			text: entry.description,
			cls: "fb-vocab-entry-desc",
		});
		descEl.setAttribute("role", "button");
		descEl.setAttribute("tabindex", "0");
		descEl.setAttribute("aria-label", `Edit description for ${entry.value}`);

		const census = this.plugin.getUsageCensus();
		if (census) {
			const usage = census[cfg.field]?.get(entry.value);
			if (usage) {
				const badge = row.createSpan({ cls: "fb-vocab-usage", text: `${usage.count}×` });
				badge.setAttribute("aria-label", `Used in ${usage.count} note(s)`);
			} else {
				row.createSpan({ cls: "fb-vocab-usage fb-vocab-usage-empty", text: "unused" });
			}
		}

		const actions = row.createDiv({ cls: "fb-vocab-actions" });

		let isEditing = false;
		let isConfirmingDelete = false;
		let confirmTimeout: number | undefined;

		const deleteBtn = actions.createEl("button", {
			text: "✕",
			cls: "fb-btn fb-btn-icon fb-btn-danger",
		});
		deleteBtn.setAttribute("aria-label", `Delete ${entry.value}`);

		const startEdit = () => {
			if (isEditing) return;
			isEditing = true;

			const valueInput = createEl("input");
			valueInput.type = "text";
			valueInput.value = entry.value;
			valueInput.className = "fb-input fb-input-inline";
			valueEl.replaceWith(valueInput);

			const descInput = createEl("input");
			descInput.type = "text";
			descInput.value = entry.description;
			descInput.className = "fb-input fb-input-flex";
			descEl.replaceWith(descInput);

			deleteBtn.addClass("fb-hidden");
			const saveIndicator = actions.createEl("button", {
				text: "✓",
				cls: "fb-btn fb-btn-icon",
			});
			saveIndicator.setAttribute("aria-label", "Save changes");

			const revert = () => {
				valueInput.replaceWith(valueEl);
				descInput.replaceWith(descEl);
				saveIndicator.remove();
				deleteBtn.removeClass("fb-hidden");
			};

			const finish = async (save: boolean) => {
				if (!isEditing) return;
				isEditing = false;

				if (!save) {
					revert();
					return;
				}

				const newVal = valueInput.value.trim();
				const newDesc = descInput.value.trim();
				const vocab = this.plugin.settings[cfg.vocabKey];

				if (!newVal) {
					revert();
					return;
				}

				if (newVal !== entry.value && vocab.some((e) => e.value === newVal)) {
					revert();
					return;
				}

				const oldVal = entry.value;
				if (newVal !== oldVal) {
					const used = this.plugin.countValueUsage(cfg.field, oldVal);
					if (used > 0) {
						const ok = await this.plugin.confirm(
							`${used} note(s) still use "${oldVal}". Renaming a vocabulary value does not update existing notes — they will be reported as invalid in the next health check.`,
							"Rename anyway"
						);
						if (!ok) {
							revert();
							return;
						}
					}
				}

				entry.value = newVal;
				entry.description = newDesc;

				if (cfg.defaultKey && this.plugin.settings[cfg.defaultKey] === oldVal) {
					setDefaultSetting(this.plugin.settings, cfg.defaultKey, newVal);
				}

				await this.plugin.saveSettings();
				this.display();
			};

			saveIndicator.addEventListener("click", () => {
				void finish(true);
			});
			valueInput.addEventListener("keydown", (e) => {
				if (e.key === "Enter") {
					e.preventDefault();
					void finish(true);
				}
				if (e.key === "Escape") {
					e.preventDefault();
					void finish(false);
				}
			});
			descInput.addEventListener("keydown", (e) => {
				if (e.key === "Enter") {
					e.preventDefault();
					void finish(true);
				}
				if (e.key === "Escape") {
					e.preventDefault();
					void finish(false);
				}
			});

			valueInput.focus();
			valueInput.select();
		};

		valueEl.addEventListener("click", startEdit);
		valueEl.addEventListener("keydown", (e) => {
			if (e.key === "Enter" || e.key === " ") {
				e.preventDefault();
				startEdit();
			}
		});
		descEl.addEventListener("click", startEdit);
		descEl.addEventListener("keydown", (e) => {
			if (e.key === "Enter" || e.key === " ") {
				e.preventDefault();
				startEdit();
			}
		});

		deleteBtn.addEventListener("click", () => {
			void (async () => {
				if (!isConfirmingDelete) {
					isConfirmingDelete = true;
					const used = this.plugin.countValueUsage(cfg.field, entry.value);
					deleteBtn.textContent = used > 0 ? `Confirm? ${used} in use` : "Confirm?";
					deleteBtn.addClass("fb-btn-warning");
					confirmTimeout = window.setTimeout(() => {
						isConfirmingDelete = false;
						deleteBtn.textContent = "✕";
						deleteBtn.removeClass("fb-btn-warning");
					}, 3000);
					return;
				}

				if (confirmTimeout) window.clearTimeout(confirmTimeout);
				const vocab = this.plugin.settings[cfg.vocabKey];
				const idx = vocab.indexOf(entry);
				if (idx >= 0) {
					vocab.splice(idx, 1);
					if (cfg.defaultKey && this.plugin.settings[cfg.defaultKey] === entry.value) {
						setDefaultSetting(
							this.plugin.settings,
							cfg.defaultKey,
							vocab.length > 0 ? vocab[0].value : ""
						);
					}
					await this.plugin.saveSettings();
					this.display();
				}
			})();
		});
	}

	private renderSectionHeader(containerEl: HTMLElement, title: string, desc: string): void {
		const header = containerEl.createDiv({ cls: "fb-section-header" });
		new Setting(header).setName(title).setHeading();
		const p = header.createEl("p", { text: desc });
		p.addClass("fb-section-desc");
	}
}
