import { ValidationIssue, PluginSettings } from "../../types";

/** Optional controlled fields: blank means unset → skip vocabulary check. */
const OPTIONAL_ENUM_FIELDS = new Set(["domain"]);

function isBlank(value: unknown): boolean {
	if (value === undefined || value === null) return true;
	if (typeof value === "string" && value.trim() === "") return true;
	return false;
}

export function validateEnum(
	frontmatter: Record<string, unknown> | null,
	settings: PluginSettings
): ValidationIssue[] {
	const issues: ValidationIssue[] = [];

	if (!frontmatter) return issues;

	const vocabMap: Record<string, { value: string }[]> = {
		type: settings.typeVocabulary,
		status: settings.statusVocabulary,
		source: settings.sourceVocabulary,
		domain: settings.domainVocabulary,
	};

	for (const [field, vocab] of Object.entries(vocabMap)) {
		if (!vocab || vocab.length === 0) continue;

		const value = frontmatter[field];
		if (isBlank(value)) {
			// domain (and any future optional enum): empty = not set, do not check
			if (OPTIONAL_ENUM_FIELDS.has(field)) continue;
			// required enums still validated when blank string is present
		}
		if (value === undefined || value === null) continue;

		if (typeof value !== "string" && typeof value !== "number" && typeof value !== "boolean") {
			continue;
		}
		const strValue = String(value).trim();
		if (OPTIONAL_ENUM_FIELDS.has(field) && strValue === "") continue;

		const allowedValues = vocab.map((e) => e.value);
		if (!allowedValues.includes(strValue)) {
			issues.push({
				field,
				severity: "warning",
				kind: "invalid-enum",
				value: strValue,
				message: `Invalid value for ${field}: "${strValue}". Allowed: ${allowedValues.join(", ")}`,
			});
		}
	}

	return issues;
}
