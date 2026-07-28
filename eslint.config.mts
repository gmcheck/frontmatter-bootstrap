import obsidianmd from "eslint-plugin-obsidianmd";
import tseslint from "typescript-eslint";
import globals from "globals";
import { globalIgnores, defineConfig } from "eslint/config";

export default defineConfig(
	globalIgnores([
		"node_modules/**",
		"dist/**",
		"zips/**",
		".slim/**",
		"esbuild.config.mjs",
		"scripts/**",
		"main.js",
		"package.json",
		"package-lock.json",
		"tsconfig.json",
		"versions.json",
		"data.json",
		"eslint.config.mts",
	]),
	{
		files: ["**/*.ts"],
		languageOptions: {
			globals: {
				...globals.browser,
			},
			parser: tseslint.parser,
			parserOptions: {
				projectService: true,
				tsconfigRootDir: import.meta.dirname,
			},
		},
	},
	...obsidianmd.configs.recommended,
	{
		files: ["**/*.ts"],
		rules: {
			// Keep Obsidian rules; soften generic TS noise for settings/migration code
			"@typescript-eslint/no-explicit-any": "off",
			"@typescript-eslint/no-unsafe-assignment": "off",
			"@typescript-eslint/no-unsafe-member-access": "off",
			"@typescript-eslint/no-unsafe-call": "off",
			"@typescript-eslint/no-unsafe-argument": "off",
			"@typescript-eslint/no-misused-promises": "off",
			"@typescript-eslint/no-floating-promises": "off",
			"@typescript-eslint/no-unnecessary-type-assertion": "off",
			"@typescript-eslint/no-unused-vars": ["warn", { argsIgnorePattern: "^_" }],
			// Brand / product name casing
			"obsidianmd/ui/sentence-case": [
				"warn",
				{
					brands: ["Frontmatter Bootstrap", "YAML", "Dataview"],
					acronyms: ["OK", "UI", "API"],
				},
			],
			// Declarative settings API is Obsidian 1.13+; keep display() for minAppVersion
			"obsidianmd/settings-tab/prefer-setting-definitions": "off",
		},
	}
);
