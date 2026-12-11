# Frontmatter Bootstrap — Detailed Guide

## Overview

**Frontmatter Bootstrap** is an Obsidian plugin that provides a long-lived, low-friction **metadata infrastructure** for notes.

It is **not** an AI plugin, a full PKM system, or an auto-classifier. It is a **minimal, stable, predictable** bootstrap for YAML frontmatter conventions.

### Design principles

- **Minimal** — only what is necessary  
- **Stable** — no short-lived feature churn  
- **Low intrusion** — does not rewrite historical notes on install  
- **Predictable** — explicit behavior, no silent bulk edits  
- **Deterministic** — no semantic analysis of note bodies  

---

## Features

### 1. Auto-insert frontmatter on new notes

When a new Markdown file is created, a YAML template is inserted **only if all** of the following hold:

1. Extension is `.md`  
2. File content is completely empty  
3. There is no existing frontmatter  

Files that already have content or frontmatter are left untouched.

#### Default template

```yaml
---
type: note
domain:
status: active
created: YYYY-MM-DD
updated: YYYY-MM-DD
source: personal
tags:
---
```

Dates use today’s date when those options are enabled.

#### Field roles

| Field | Role | Notes |
|-------|------|--------|
| `type` | Structure | Required on convention notes; vocabulary-controlled |
| `domain` | Optional classification | May be empty; non-empty values must be in domain vocabulary |
| `status` | Lifecycle | Required on convention notes; vocabulary-controlled |
| `source` | Origin | Required on convention notes; vocabulary-controlled |
| `created` | Date | Inserted if “Track created date” is on |
| `updated` | Date | Inserted if “Track updated date” is on; may auto-update on save |
| `tags` | Tags | Left for the user; empty array by default |

#### Vocabularies

`type`, `status`, `source`, and `domain` use editable vocabularies (`value` + `description`) in **Settings → Field schemas**.

**Defaults:**

| Field | Default values |
|-------|----------------|
| `type` | `note`, `project` |
| `status` | `active`, `done`, `archived` |
| `source` | `personal`, `external` |
| `domain` | `work`, `study`, `life`, `project`, `reference` |

---

### 2. Auto-update `updated` on save

When enabled (default **on**):

1. Listen for file modify events  
2. If frontmatter already has `updated`, set it to today’s `YYYY-MM-DD`  
3. Do **not** add `updated` if missing  
4. Do **not** change `created` or the note body  
5. Debounce **500ms** per path  

Turn off under **Auto-update modified date on save**. If “Track updated date” is off, new notes omit `updated` and auto-update does nothing useful for those notes.

---

### 3. Metadata Health Check

Command palette: **Metadata Health Check**

Scopes: **Current Note** / **Current Folder** (recursive) / **Entire Vault**

#### Scope (what is checked)

A note is a **convention note** if frontmatter has at least one of:

`type` · `domain` · `status` · `source`

**Skipped (not listed as errors):**

- No frontmatter  
- Only unrelated keys (e.g. `tags`, `aliases`)  
- The report file itself: `Metadata Health Report.md`  

#### Checks (on convention notes only)

1. **Required fields**  
   - Always: `type`, `status`, `source`  
   - `created` only if “Track created date” is on  
   - `updated` only if “Track updated date” is on  
   - `domain` is **not** required (empty is OK)  

2. **Vocabulary (enum)**  
   - `type` / `status` / `source`: value must be in the corresponding vocabulary when present  
   - `domain`: **empty / whitespace → not checked**; non-empty must be in domain vocabulary  
   - Empty vocabulary for a field → enum check for that field is skipped  

3. **Date format**  
   - If `created` / `updated` exist, must match `YYYY-MM-DD`  

4. **Likely typos** (info)  
   - e.g. `statu` → `status`  

#### Output

- Writes/overwrites vault-root **`Metadata Health Report.md`**  
- Opens the report  
- Uses `[[wikilinks]]` to files  
- Does **not** modify other notes  

---

## Settings

**Settings → Community plugins → Frontmatter Bootstrap**

| Section | Purpose |
|---------|---------|
| **Notes behavior** | Track created / updated; auto-update `updated` on save |
| **Field schemas** | Vocabularies for type / status / source / domain; defaults for type/status/source |
| **Template** | Optional custom YAML (`{{date}}` → `YYYY-MM-DD`). Non-empty replaces the default template entirely |
| **Advanced** | Reset all settings (double-confirm within 3 seconds) |

Vocabulary UI: click value/description to edit; hover to delete (confirm); `+ Add` with empty/duplicate validation; `Enter` save, `Esc` cancel.

---

## Safety

1. No bulk rewrite of historical notes on install  
2. Insert only on new empty `.md` without frontmatter  
3. Frontmatter only (Obsidian `processFrontMatter`) — no body analysis  
4. No auto tags / auto domain inference  
5. No network / AI  
6. Health check is manual and read-only (except the report note)  
7. Existing frontmatter keys are not overwritten on insert  

---

## Compatibility

Obsidian Properties, standard YAML, Dataview, Bases, desktop and mobile (`isDesktopOnly: false`).

### Example Dataview

```dataview
TABLE type, status, created
WHERE type = "project" AND status = "active"
SORT created DESC
```

```dataview
LIST
WHERE domain = "work" AND status != "archived"
```

---

## Commands

| Command | Description |
|---------|-------------|
| Metadata Health Check | Run convention health check and open the report |

---

## FAQ

**Q: New notes don’t get a template?**  
Must be empty `.md` with no frontmatter. Notes created from non-empty templates won’t trigger insert.

**Q: Can I change templates on old notes?**  
No automatic rewrite. Edit Properties manually or with other tools.

**Q: When does `updated` change?**  
On save, if the field exists and the value is not already today (500ms debounce).

**Q: Does Health Check modify my notes?**  
Only creates/updates `Metadata Health Report.md`.

**Q: Why isn’t a tags-only note in the report?**  
It is outside the convention (no type/domain/status/source).

**Q: Empty `domain`?**  
Not required; not vocabulary-checked. Non-empty domain must be in the domain vocabulary.

**Q: Custom template vs defaults?**  
A non-empty custom template fully replaces the default template (including default type/status/source).

---

## Version

- **Plugin version:** 1.0.3  
- **Min Obsidian:** 1.4.4  

- **Platforms:** Desktop and mobile  

---

## Local development & packaging

### Requirements

- Node.js ≥ 18  
- npm ≥ 9  
- PowerShell 5+ on Windows (zip script)  

### Setup

```bash
npm install
```

### Link into a vault (optional)

```powershell
# Replace with your paths (admin may be required for symlinks)
New-Item -ItemType SymbolicLink `
  -Path "path\to\vault\.obsidian\plugins\frontmatter-bootstrap" `
  -Target "path\to\frontmatter-bootstrap"
```

Or develop directly under `<vault>/.obsidian/plugins/frontmatter-bootstrap/`.

### Commands

```bash
npm install          # dependencies
npm run dev          # watch: src/ → main.js
npm run build        # production main.js
npm run deploy       # production build + zip under zips/ (gitignored)
npm run lint         # eslint + eslint-plugin-obsidianmd
node scripts/smoke-test.mjs   # offline logic smoke tests
```

Reload the plugin in Obsidian (`Ctrl/Cmd+R` or disable/enable) after build.

### Release assets

Zip / GitHub Release must include:

- `main.js`  
- `manifest.json`  
- `styles.css`  

Version comes from `manifest.json`. Tag the GitHub Release with the **same** version string (**no** `v` prefix), e.g. `1.0.0`.

### Project layout

```
frontmatter-bootstrap/
├── src/                 # TypeScript
│   ├── main.ts
│   ├── settings.ts
│   ├── metadata.ts
│   ├── template.ts
│   ├── types.ts
│   └── validation/
├── scripts/
│   ├── deploy.mjs
│   └── smoke-test.mjs
├── docs/
│   └── DEVELOPING.md    # this file
├── styles.css
├── main.js
├── manifest.json
├── versions.json
├── esbuild.config.mjs
└── package.json
```

### Publish checklist

1. Sync `version` in `manifest.json` and `package.json`  
2. Update `versions.json`: `"pluginVersion": "minAppVersion"`  
3. Update version section in this doc  
4. `npm run build` (or `deploy`)  
5. Push default branch  
6. GitHub Release tag = version; attach the three files  
7. First community listing: PR to [obsidianmd/obsidian-releases](https://github.com/obsidianmd/obsidian-releases) `community-plugins.json`  

---

## Feedback

- Obsidian forum  
- GitHub Issues on this repository  
