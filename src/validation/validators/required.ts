import { ValidationIssue, getRequiredFields, PluginSettings } from "../../types";

/** Only called for convention notes. Required set depends on date-tracking settings. */
export function validateRequired(
	frontmatter: Record<string, unknown>,
	settings: PluginSettings
): ValidationIssue[] {
	const issues: ValidationIssue[] = [];
	const required = getRequiredFields(settings);

	for (const field of required) {
		if (frontmatter[field] === undefined || frontmatter[field] === null) {
			issues.push({
				field,
				severity: "warning",
				kind: "missing-required",
				message: `Missing required field: ${field}`,
			});
		}
	}

	return issues;
}
