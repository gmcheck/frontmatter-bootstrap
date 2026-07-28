export interface VocabEntry {
	value: string;
	description: string;
}

export const DEFAULT_TYPE_VOCABULARY: VocabEntry[] = [
	{ value: "note", description: "General knowledge note" },
	{ value: "project", description: "Project-oriented content with a lifecycle" },
];

export const DEFAULT_STATUS_VOCABULARY: VocabEntry[] = [
	{ value: "active", description: "Currently active and maintained" },
	{ value: "done", description: "Completed, but still in active knowledge space" },
	{ value: "archived", description: "Archived from active knowledge space" },
];

export const DEFAULT_SOURCE_VOCABULARY: VocabEntry[] = [
	{ value: "personal", description: "Personal thinking/organization" },
	{ value: "external", description: "External material organization" },
];

export const DEFAULT_DOMAIN_VOCABULARY: VocabEntry[] = [
	{ value: "work", description: "Work and professional topics" },
	{ value: "study", description: "Learning and study notes" },
	{ value: "life", description: "Personal life and daily matters" },
	{ value: "project", description: "Projects with a defined goal" },
	{ value: "reference", description: "Reference material and lookups" },
];

/** @deprecated Use DEFAULT_DOMAIN_VOCABULARY instead */
export const DEFAULT_DOMAINS: string[] = DEFAULT_DOMAIN_VOCABULARY.map((e) => e.value);

/** Core convention markers (opt-in). Dates are optional and settings-driven. */
export const CONVENTION_FIELDS: string[] = ["type", "domain", "status", "source"];

/** Always required on convention notes (domain may be empty string). */
export const CORE_REQUIRED_FIELDS: string[] = ["type", "status", "source"];

export const DATE_FIELDS: string[] = ["created", "updated"];

export const KNOWN_FIELDS: string[] = [
	"type",
	"domain",
	"status",
	"created",
	"updated",
	"source",
	"tags",
];

/** Required fields for health check, honoring date tracking toggles. */
export function getRequiredFields(settings: {
	enableCreated: boolean;
	enableUpdated: boolean;
}): string[] {
	const fields = [...CORE_REQUIRED_FIELDS];
	if (settings.enableCreated) fields.push("created");
	if (settings.enableUpdated) fields.push("updated");
	return fields;
}

/** @deprecated Use getRequiredFields(settings) */
export const REQUIRED_FIELDS: string[] = ["type", "status", "source"];

export interface PluginSettings {
	defaultType: string;
	defaultStatus: string;
	defaultSource: string;
	typeVocabulary: VocabEntry[];
	statusVocabulary: VocabEntry[];
	sourceVocabulary: VocabEntry[];
	enableCreated: boolean;
	enableUpdated: boolean;
	autoUpdateModifiedDate: boolean;
	customTemplate: string;
	domainVocabulary: VocabEntry[];
}

export const DEFAULT_SETTINGS: PluginSettings = {
	defaultType: "note",
	defaultStatus: "active",
	defaultSource: "personal",
	typeVocabulary: [...DEFAULT_TYPE_VOCABULARY],
	statusVocabulary: [...DEFAULT_STATUS_VOCABULARY],
	sourceVocabulary: [...DEFAULT_SOURCE_VOCABULARY],
	enableCreated: true,
	enableUpdated: true,
	autoUpdateModifiedDate: true,
	customTemplate: "",
	domainVocabulary: [...DEFAULT_DOMAIN_VOCABULARY],
};

export interface FrontMatterData {
	type?: string;
	domain?: string;
	status?: string;
	created?: string;
	updated?: string;
	source?: string;
	tags?: string[] | string;
}

export type ValidationSeverity = "warning" | "info";

export interface ValidationIssue {
	field: string;
	severity: ValidationSeverity;
	message: string;
}

export interface FileValidationResult {
	filePath: string;
	issues: ValidationIssue[];
}

export type ValidationScope = "current" | "folder" | "vault";

/** Vault-root report note written by Metadata Health Check (excluded from scans). */
export const HEALTH_REPORT_PATH = "Metadata Health Report.md";
