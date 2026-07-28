import { App, PluginSettingTab, Setting } from "obsidian";
import { VocabEntry, DEFAULT_SETTINGS } from "./types";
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
	{ label: "Type", field: "type", description: "Defines the structural role of a note.", vocabKey: "typeVocabulary", hasDefault: true, defaultKey: "defaultType" },
	{ label: "Status", field: "status", description: "Represents lifecycle state.", vocabKey: "statusVocabulary", hasDefault: true, defaultKey: "defaultStatus" },
	{ label: "Source", field: "source", description: "Represents content origin.", vocabKey: "sourceVocabulary", hasDefault: true, defaultKey: "defaultSource" },
	{ label: "Domains", field: "domain", description: "Knowledge domains used for classification.", vocabKey: "domainVocabulary", hasDefault: false },
];

export class FrontmatterBootstrapSettingTab extends PluginSettingTab {
	plugin: FrontmatterBootstrapPlugin;

	constructor(app: App, plugin: FrontmatterBootstrapPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();

		// Title - default Obsidian h2 size for visual consistency
		const title = containerEl.createEl("h2", { text: "Frontmatter Bootstrap" });
		title.addClass("fb-title");

		this.renderNotesBehaviorSection(containerEl);
		this.renderFieldSchemasSection(containerEl);
		this.renderTemplateSection(containerEl);
		this.renderAdvancedSection(containerEl);
	}

	// =========================================================================
	// Section: Notes behavior
	// =========================================================================
	private renderNotesBehaviorSection(containerEl: HTMLElement): void {
		const section = containerEl.createDiv({ cls: "fb-section" });
		this.renderSectionHeader(section, "Notes behavior", "Controls when and how frontmatter is managed.");

		new Setting(section)
			.setName("Track created date")
			.setDesc("Insert the 'created' field when creating new notes")
			.addToggle((toggle) => {
				toggle.setValue(this.plugin.settings.enableCreated)
					.onChange(async (v) => {
						this.plugin.settings.enableCreated = v;
						await this.plugin.saveSettings();
					});
			});

		new Setting(section)
			.setName("Track updated date")
			.setDesc("Insert the 'updated' field when creating new notes")
			.addToggle((toggle) => {
				toggle.setValue(this.plugin.settings.enableUpdated)
					.onChange(async (v) => {
						this.plugin.settings.enableUpdated = v;
						await this.plugin.saveSettings();
					});
			});

		new Setting(section)
			.setName("Auto-update modified date on save")
			.setDesc("Automatically update the 'updated' field whenever the file is saved")
			.addToggle((toggle) => {
				toggle.setValue(this.plugin.settings.autoUpdateModifiedDate)
					.onChange(async (v) => {
						this.plugin.settings.autoUpdateModifiedDate = v;
						await this.plugin.saveSettings();
					});
			});
	}

	// =========================================================================
	// Section: Field schemas
	// =========================================================================
	private renderFieldSchemasSection(containerEl: HTMLElement): void {
		const section = containerEl.createDiv({ cls: "fb-section" });
		this.renderSectionHeader(section, "Field schemas", "Define the allowed values for each field. Click any value or description to edit inline.");

		for (const cfg of VOCAB_FIELDS) {
			this.renderVocabularySection(section, cfg);
		}
	}

	// =========================================================================
	// Section: Template
	// =========================================================================
	private renderTemplateSection(containerEl: HTMLElement): void {
		const section = containerEl.createDiv({ cls: "fb-section" });
		this.renderSectionHeader(section, "Template", "Override the default frontmatter template. Leave empty to use the default template.");

		new Setting(section)
			.setName("Custom YAML template")
			.setDesc("Use {{date}} for YYYY-MM-DD. Format: key: value per line.")
			.setClass("fb-template-textarea")
			.addTextArea((text) => {
				text.setPlaceholder("type: note\nstatus: active\ncreated: {{date}}")
					.setValue(this.plugin.settings.customTemplate)
					.onChange(async (v) => {
						this.plugin.settings.customTemplate = v;
						await this.plugin.saveSettings();
					});
				text.inputEl.rows = 8;
				text.inputEl.cols = 50;
			});
	}

	// =========================================================================
	// Section: Advanced
	// =========================================================================
	private renderAdvancedSection(containerEl: HTMLElement): void {
		const section = containerEl.createDiv({ cls: "fb-section" });
		this.renderSectionHeader(section, "Advanced", "Maintenance operations. Proceed with caution.");

		const dangerZone = section.createDiv({ cls: "fb-danger-zone" });
		new Setting(dangerZone)
			.setName("Reset all settings")
			.setDesc("Restore all settings to their default values. This action cannot be undone.")
			.addButton((btn) => {
				let confirming = false;
				let confirmTimer: number | undefined;
				btn.setButtonText("Reset")
					.setWarning()
					.onClick(async () => {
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
						this.plugin.settings = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
						await this.plugin.saveSettings();
						this.display();
					});
			});
	}

	// =========================================================================
	// Vocabulary section renderer
	// =========================================================================
	private renderVocabularySection(containerEl: HTMLElement, cfg: VocabFieldConfig): void {
		const card = containerEl.createDiv({ cls: "fb-vocab-card" });

		// Header
		const header = card.createDiv({ cls: "fb-vocab-header" });
		const titleArea = header.createDiv({ cls: "fb-vocab-title-area" });
		titleArea.createEl("span", { text: cfg.label, cls: "fb-vocab-label" });
		titleArea.createEl("span", { text: cfg.description, cls: "fb-vocab-desc" });

		const addBtn = header.createEl("button", { text: "+ Add", cls: "fb-btn" });

		// List
		const listEl = card.createDiv({ cls: "fb-vocab-list" });
		const vocab = this.plugin.settings[cfg.vocabKey];

		this.renderVocabList(listEl, vocab, cfg);

		// Add form
		const addForm = card.createDiv({ cls: "fb-vocab-add-form" });
		addForm.style.display = "none";

		const valueInput = addForm.createEl("input", { type: "text", placeholder: "Value", cls: "fb-input" });
		const descInput = addForm.createEl("input", { type: "text", placeholder: "Description (optional)", cls: "fb-input" });
		descInput.style.flex = "1";
		const saveBtn = addForm.createEl("button", { text: "Save", cls: "fb-btn fb-btn-primary" });
		const cancelBtn = addForm.createEl("button", { text: "Cancel", cls: "fb-btn" });
		const errEl = addForm.createDiv({ cls: "fb-vocab-error" });

		const closeAddForm = () => {
			addForm.style.display = "none";
			valueInput.value = "";
			descInput.value = "";
			errEl.textContent = "";
		};

		const openAddForm = () => {
			addForm.style.display = "flex";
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
		saveBtn.addEventListener("click", submitAdd);
		cancelBtn.addEventListener("click", closeAddForm);

		valueInput.addEventListener("keydown", (e) => {
			if (e.key === "Enter") { e.preventDefault(); submitAdd(); }
			if (e.key === "Escape") { closeAddForm(); }
		});
		descInput.addEventListener("keydown", (e) => {
			if (e.key === "Enter") { e.preventDefault(); submitAdd(); }
			if (e.key === "Escape") { closeAddForm(); }
		});

		// Default value dropdown (only for fields with a default)
		if (cfg.hasDefault && cfg.defaultKey) {
			new Setting(card)
				.setName(`Default ${cfg.label.toLowerCase()}`)
				.setDesc("Selected value is applied when inserting frontmatter on new notes.")
				.addDropdown((dropdown) => {
					dropdown.addOption("", "— select —");
					for (const entry of vocab) {
						dropdown.addOption(entry.value, entry.value);
					}
					dropdown.setValue(this.plugin.settings[cfg.defaultKey!] || "")
						.onChange(async (v) => {
							(this.plugin.settings as any)[cfg.defaultKey!] = v;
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
			empty.textContent = `No ${cfg.label.toLowerCase()} entries yet. Click "+ Add" to create one.`;
			return;
		}

		vocab.forEach((entry) => {
			this.renderVocabRow(listEl, entry, cfg);
		});
	}

	private renderVocabRow(
		listEl: HTMLElement,
		entry: VocabEntry,
		cfg: VocabFieldConfig
	): void {
		const row = listEl.createDiv({ cls: "fb-vocab-row" });

		// Value (click to edit)
		const valueEl = row.createEl("span", { text: entry.value, cls: "fb-vocab-value" });
		valueEl.setAttribute("role", "button");
		valueEl.setAttribute("tabindex", "0");
		valueEl.setAttribute("aria-label", `Edit value ${entry.value}`);

		// Description (click to edit)
		const descEl = row.createEl("span", { text: entry.description, cls: "fb-vocab-entry-desc" });
		descEl.setAttribute("role", "button");
		descEl.setAttribute("tabindex", "0");
		descEl.setAttribute("aria-label", `Edit description for ${entry.value}`);

		// Actions (hover-revealed)
		const actions = row.createDiv({ cls: "fb-vocab-actions" });

		let isEditing = false;
		let isConfirmingDelete = false;
		let confirmTimeout: number | undefined;

		const deleteBtn = actions.createEl("button", { text: "✕", cls: "fb-btn fb-btn-icon fb-btn-danger" });
		deleteBtn.setAttribute("aria-label", `Delete ${entry.value}`);

		const startEdit = () => {
			if (isEditing) return;
			isEditing = true;

			const valueInput = document.createElement("input");
			valueInput.type = "text";
			valueInput.value = entry.value;
			valueInput.className = "fb-input fb-input-inline";
			valueEl.replaceWith(valueInput);

			const descInput = document.createElement("input");
			descInput.type = "text";
			descInput.value = entry.description;
			descInput.className = "fb-input";
			descInput.style.flex = "1";
			descEl.replaceWith(descInput);

			deleteBtn.style.display = "none";
			const saveIndicator = actions.createEl("button", { text: "✓", cls: "fb-btn fb-btn-icon" });
			saveIndicator.setAttribute("aria-label", "Save changes");

			const finish = async (save: boolean) => {
				if (!isEditing) return;
				isEditing = false;

				if (save) {
					const newVal = valueInput.value.trim();
					const newDesc = descInput.value.trim();
					const vocab = this.plugin.settings[cfg.vocabKey];

					if (!newVal) {
						// restore original
						valueInput.replaceWith(valueEl);
						descInput.replaceWith(descEl);
						saveIndicator.remove();
						deleteBtn.style.display = "";
						return;
					}

					// Check duplicate (excluding current entry)
					if (newVal !== entry.value && vocab.some((e) => e.value === newVal)) {
						valueInput.replaceWith(valueEl);
						descInput.replaceWith(descEl);
						saveIndicator.remove();
						deleteBtn.style.display = "";
						// Could show a transient notice; for simplicity, just cancel
						return;
					}

					const oldVal = entry.value;
					entry.value = newVal;
					entry.description = newDesc;

					// If default referenced this value, keep in sync
					if (cfg.defaultKey && this.plugin.settings[cfg.defaultKey] === oldVal) {
						(this.plugin.settings as any)[cfg.defaultKey] = newVal;
					}

					await this.plugin.saveSettings();
					this.display();
				} else {
					valueInput.replaceWith(valueEl);
					descInput.replaceWith(descEl);
					saveIndicator.remove();
					deleteBtn.style.display = "";
				}
			};

			saveIndicator.addEventListener("click", () => finish(true));
			valueInput.addEventListener("keydown", (e) => {
				if (e.key === "Enter") { e.preventDefault(); finish(true); }
				if (e.key === "Escape") { e.preventDefault(); finish(false); }
			});
			descInput.addEventListener("keydown", (e) => {
				if (e.key === "Enter") { e.preventDefault(); finish(true); }
				if (e.key === "Escape") { e.preventDefault(); finish(false); }
			});

			valueInput.focus();
			valueInput.select();
		};

		valueEl.addEventListener("click", startEdit);
		valueEl.addEventListener("keydown", (e) => {
			if (e.key === "Enter" || e.key === " ") { e.preventDefault(); startEdit(); }
		});
		descEl.addEventListener("click", startEdit);
		descEl.addEventListener("keydown", (e) => {
			if (e.key === "Enter" || e.key === " ") { e.preventDefault(); startEdit(); }
		});

		deleteBtn.addEventListener("click", async () => {
			if (!isConfirmingDelete) {
				isConfirmingDelete = true;
				deleteBtn.textContent = "Confirm?";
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
					(this.plugin.settings as any)[cfg.defaultKey] = vocab.length > 0 ? vocab[0].value : "";
				}
				await this.plugin.saveSettings();
				this.display();
			}
		});
	}

	// =========================================================================
	// Helpers
	// =========================================================================
	private renderSectionHeader(containerEl: HTMLElement, title: string, desc: string): void {
		const header = containerEl.createDiv({ cls: "fb-section-header" });
		header.createEl("h3", { text: title });
		const p = header.createEl("p", { text: desc });
		p.addClass("fb-section-desc");
	}
}
