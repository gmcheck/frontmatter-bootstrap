import { App, Modal, Setting } from "obsidian";

export class ConfirmModal extends Modal {
	private message: string;
	private confirmText: string;
	private onResult: (confirmed: boolean) => void;
	private decided = false;

	constructor(
		app: App,
		message: string,
		confirmText: string,
		onResult: (confirmed: boolean) => void
	) {
		super(app);
		this.message = message;
		this.confirmText = confirmText;
		this.onResult = onResult;
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.createEl("p", { text: this.message });

		const buttons = contentEl.createDiv({ cls: "modal-button-container" });
		buttons
			.createEl("button", { text: "Cancel" })
			.addEventListener("click", () => this.finish(false));
		buttons
			.createEl("button", { text: this.confirmText, cls: "mod-cta" })
			.addEventListener("click", () => this.finish(true));
	}

	onClose(): void {
		this.contentEl.empty();
		if (!this.decided) {
			this.decided = true;
			this.onResult(false);
		}
	}

	private finish(confirmed: boolean): void {
		this.decided = true;
		this.onResult(confirmed);
		this.close();
	}
}

export interface VocabProposal {
	field: string;
	value: string;
	count: number;
}

function proposalKey(proposal: VocabProposal): string {
	return `${proposal.field}\u0000${proposal.value}`;
}

export class VocabProposalModal extends Modal {
	private proposals: VocabProposal[];
	private onSubmit: (selected: VocabProposal[]) => void;
	private selected = new Set<string>();

	constructor(
		app: App,
		proposals: VocabProposal[],
		onSubmit: (selected: VocabProposal[]) => void
	) {
		super(app);
		this.proposals = proposals;
		this.onSubmit = onSubmit;
	}

	onOpen(): void {
		const { contentEl } = this;

		new Setting(contentEl).setName("Out-of-vocabulary values").setHeading();
		contentEl.createEl("p", {
			cls: "setting-item-description",
			text: "These values appear in your notes but are not part of the convention yet. Adding one only edits the vocabulary — no note is modified.",
		});

		for (const proposal of this.proposals) {
			new Setting(contentEl)
				.setName(proposal.value)
				.setDesc(`${proposal.field} · used in ${proposal.count} note(s)`)
				.addToggle((toggle) =>
					toggle.setValue(false).onChange((enabled) => {
						if (enabled) this.selected.add(proposalKey(proposal));
						else this.selected.delete(proposalKey(proposal));
					})
				);
		}

		const buttons = contentEl.createDiv({ cls: "modal-button-container" });
		buttons
			.createEl("button", { text: "Cancel" })
			.addEventListener("click", () => this.close());
		buttons
			.createEl("button", { text: "Add selected to vocabulary", cls: "mod-cta" })
			.addEventListener("click", () => {
				const picked = this.proposals.filter((proposal) =>
					this.selected.has(proposalKey(proposal))
				);
				this.close();
				this.onSubmit(picked);
			});
	}

	onClose(): void {
		this.contentEl.empty();
	}
}
