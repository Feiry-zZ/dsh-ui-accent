# dsh-ui-accent · accent colors for DSH

English | [简体中文](./README.md)

Colorize the conversation area of DeepSeek Harness (DSH) by meaning and manage the palette with templates in **Settings → Accent colors**. The system template ships with separate light and dark original palettes; pressing **Apply** saves color changes to the current template, while choosing a template applies it immediately. Everything is stored only in your browser (`localStorage`) — never in `settings.yaml`.

The plugin ships as a **DSH bundle** on npm: `@feiry-zz/dsh-ui-accent`. Install it by package name from the DSH plugin manager — on Windows, macOS and Linux alike.

The panel follows the DSH locale setting (all 8 languages DSH ships, via the `locale` service). Template selection, dual-theme preview and all 20 color categories live in the settings panel.

![Effect preview](./preview/preview-en.png)

Settings panel: the template toolbar sits at the top, and the preview box is 220px tall and sticks to the top of the content area. You can independently switch the preview background between light and dark. Color edits preview live; pressing **Apply** saves them to the current template.

![Settings panel](./preview/panel-en.png)

## Features

- **Color by meaning**: result titles, bold text, inline code, thinking, questions, context injection, 10 tool categories — run command, edit, write, read, search, code, task, skill, plugin and other tools — plus the computer-use (cua) group: call header, pointer actions, keyboard input and screenshot (20 in total). The `cua_run_code` source row follows the **Code** color.
- **System and custom templates**: the default template is a system template with the **Follow theme** scope and two independent palettes for light and dark. Create named custom templates yourself with a scope of Light only, Dark only or Universal (one shared palette for both themes).
- **Apply to the current template**: dragging pickers, entering hex values, reverting or using the original color only changes the preview and draft. **Apply** saves them to the current template. Applying never creates a template automatically; when the default system template is current, its light or dark palette is updated in place.
- **Revert versus reset**: every template supports per-item and whole-draft **Revert** to the last applied values. **Use original** sets a category to no override so it keeps the DSH color. Only system templates have **Reset original colors**, and it resets only the palette for the current resolved DSH theme while leaving the other theme untouched.
- **Explicit template management**: creating a template requires a name and theme scope and copies the current preview colors. Templates can be renamed; custom templates can be deleted with confirmation, and themes using them return to the default template immediately. System templates cannot be deleted.
- **Dual-theme preview**: switch the preview background between light and dark independently of DSH; unset (`null`) categories show the DSH native color for the selected background. Creating a universal template shows both previews side by side.
- **Follows the resolved DSH theme**: selection follows the final light/dark color scheme resolved by DSH, not the raw follow-system preference. Light and dark remember separate selections, while a universal template fills both.
- **Languages and accessibility**: Chinese, English, 日本語, Español, Français, Deutsch, Русский and Português; template source and scope use text badges, buttons have readable names, and dialogs support the keyboard and Esc to cancel.
- **Extensible system templates**: original system palettes and reset baselines come from standalone JSON configs, validated and inlined at build time. Adding a system template requires no engine code change.

## Default palette

The default system template has the following original palettes; its light and dark palettes can be edited and reset independently.

| Category | Original light | Original dark |
| --- | --- | --- |
| Result title | `#7c3aed` | `#c084fc` |
| Bold text | `#be185d` | `#f472b6` |
| Inline code | Not overridden (DSH original) | Not overridden (DSH original) |
| Thinking | Not overridden (DSH original) | Not overridden (DSH original) |
| Question | `#b91c1c` | `#f87171` |
| Context injection | `#b83d0d` | `#fdba74` |
| Run command | `#1d4ed8` | `#b0cef2` |
| Edit | `#92400e` | `#fbbf24` |
| Write | `#047857` | `#34d399` |
| Read | `#3730a3` | `#a5b4fc` |
| Search | `#0369a1` | `#38bdf8` |
| Code | `#3f6212` | `#a3e635` |
| Task | `#a21caf` | `#e879f9` |
| Skill | `#9a3412` | `#fb923c` |
| Plugin | `#4f46e5` | `#818cf8` |
| Other tools | `#5b5870` | `#ded7e5` |
| Computer use (call header) | `#6d28d9` | `#d6b3f2` |
| Computer use · pointer actions | `#be123c` | `#ff9e80` |
| Computer use · keyboard input | `#8f5c0b` | `#ffd479` |
| Computer use · screenshot | `#9d174d` | `#f59ad2` |

Notes:

- All 18 solid light colors have at least 5.07:1 contrast on white and `#f5f6f7`. Inline code and thinking stay unset (`null`) so they keep the DSH theme color rather than a hard-coded one.
- When **Inline code** or **Thinking** is `null`, no override is written. After picking a color, click **Use original** on that row and then **Apply** to restore the DSH color. **Revert** only discards unapplied draft changes.
- **Computer use (cua)** colors only the call header, pointer actions, keyboard input and screenshot; the source row follows **Code**; observation and diagnostic rows such as list apps/windows, read window content and check computer access keep the DSH color and are not affected by **Other tools**.

## Usage

1. Open **Settings** in DSH — **Accent colors** appears in the left navigation.
2. Choosing a template in **Template for this theme** applies and saves the selection immediately. Templates scoped to the other theme are disabled and labelled; universal templates fill both light and dark slots.
3. Change a category's swatch or hex value to update only the preview and draft; press **Apply** to save it to the current template. When the default system template is current, Apply updates only the palette for the current resolved DSH theme and never creates a template. When a custom template is current, Apply overwrites its palette.
4. **Revert** restores a category to the last applied value of the current template. **Use original** sets it to no override (effective after Apply). **Revert all changes** discards the whole draft. None of these writes to the template library.
5. **New template** requires a name and a scope: Light only, Dark only or Universal. It copies the current preview including unapplied edits. If it applies to the current theme it becomes current immediately; if it applies only to the other theme it is saved without changing the page, draft or selection. Universal shows light and dark previews side by side.
6. Templates can be renamed at any time; renaming saves immediately without changing colors, draft, selection or scope. **Delete** is available only for custom templates and asks for confirmation; slots using the deleted template return to the default template immediately. System templates, including the default, cannot be deleted.
7. **Reset original colors** on a system template asks for confirmation and resets only the palette for the **current resolved DSH theme** (for example, resetting in light leaves dark untouched). Template names, the other theme and custom templates are unaffected.
8. The light/dark buttons above the preview only change the preview background; they do not switch the DSH theme or write storage. Unset (`null`) items show the DSH native color for that background. After a pause in color editing, the preview scrolls to the matching sample row.
9. Switching templates with unapplied color changes opens a choice: apply and switch, discard and switch, or cancel. Closing the settings panel discards unapplied color edits; saved templates and selections remain, and reopening starts from the applied state.

## Local storage and migration

- Templates live in browser `localStorage` under `dsh-accent.templates.v4`: the selected template for light and dark, full palettes of custom templates, per-theme palette overrides for system templates, and local renames of system templates. Selecting, creating, renaming, deleting and resetting save immediately; colors save only when you press **Apply**.
- Older `dsh-accent.colors.v3` data (and older v2/v1) is migrated only when no v4 data exists: old color differences are interpreted as dark-palette values and become overrides on the default system template’s dark palette, light uses the new original palette, both slots select the default template, and no custom template is created automatically.
- After migration the old `v3` entry remains as a read-only rollback backup but is no longer read or updated. A corrupt v4 entry is not discarded to re-migrate old data. Uninstalling the plugin does not clear local storage; reinstalling restores templates and selections.

> If **Accent colors** does not show up in Settings yet, refresh the window once (`Ctrl+R`).

## Install

The plugin ships as a **DSH bundle** on npm — `@feiry-zz/dsh-ui-accent`. Pick either method below.

### Option 1: plugin manager (recommended, works everywhere)

In DSH open **Settings → Plugins → Add plugin** and enter the package name or address:

```
@feiry-zz/dsh-ui-accent
```

You can also append `@latest` to install the newest release (`@feiry-zz/dsh-ui-accent@latest`), or paste the Git repository URL (`https://github.com/Feiry-zZ/dsh-ui-accent.git`) to install from source. DSH layers the bundle patch (`cordis.patch.yml`) onto the profile, which activates the plugin. Refresh the window once (`Ctrl+R` / `Cmd+R`) if the settings entry is not there yet. No Node, no manual links.

### Option 2: local link (for hacking on the code)

Best when you want to edit the checkout and rely on HMR. Requires Node `>=24.20.0` and pnpm `12.18.0` (matching the project's `engines` and `packageManager`):

```bash
git clone git@github.com:Feiry-zZ/dsh-ui-accent.git
cd dsh-ui-accent
pnpm install
pnpm run install:local
```

The install script itself only uses the Node standard library and is executed through the project's `tsx` dependency (so **Windows, macOS and Linux** behave the same). It does two things under `<DSH_HOME>/profiles/desktop` (`<DSH_HOME>` defaults to `~/.dsh`, override with the `DSH_HOME` environment variable):

1. creates `node_modules/@feiry-zz/dsh-ui-accent` as a directory link to this repository — a junction on Windows, a symlink on macOS and Linux;
2. appends this entry to the profile's `cordis.patch.yml`:

```yaml
- insert:
    - id: ui-accent
      name: '@feiry-zz/dsh-ui-accent'
```

No script needed if you prefer the manual route — it is equivalent to the two steps above:

```bash
# Windows (CMD or PowerShell; create the scope directory first)
mkdir "%USERPROFILE%\.dsh\profiles\desktop\node_modules\@feiry-zz"
mklink /J "%USERPROFILE%\.dsh\profiles\desktop\node_modules\@feiry-zz\dsh-ui-accent" "D:\path\to\dsh-ui-accent"

# macOS / Linux
mkdir -p ~/.dsh/profiles/desktop/node_modules/@feiry-zz
ln -s "$(pwd)" ~/.dsh/profiles/desktop/node_modules/@feiry-zz/dsh-ui-accent
```

Then append the YAML block above to the end of the profile's `cordis.patch.yml`.

> ⚠️ The two methods are mutually exclusive: once installed through the plugin manager, do not run `pnpm run install:local` — it would register a second `ui-accent` entry. Uninstall first if you want to switch.

On activation the host half appends a line to `<DSH_HOME>/logs/ui-accent.log`:

```
[2026-11-03T06:03:04.391Z] host half activated
[2026-11-03T06:03:04.697Z] client bundle ready rev=f96bd4d53c1a
```

(Later changes to the client bundle are hot-reloaded by `@deepseek-ai/dsh-client-hmr` and no longer reach the host log.)

## Development

Build, tests, bundle contract and release steps live in [AGENTS.md](./AGENTS.md).

## Uninstall

- **Plugin manager install**: uninstall the bundle in **Settings → Plugins** — it removes the plugin entry it registered.
- **Local link install**: `pnpm run uninstall:local` (removes the link and strips the entry from the profile's `cordis.patch.yml`, backing it up as `.bak` first).

Both need a window refresh (`Ctrl+R` / `Cmd+R`) before the settings page disappears: the host half unloads immediately, but the settings page and the color styles are registered by the client bundle.

To do the local-link variant by hand:

1. remove the `ui-accent` `insert` block (plus the two comment lines above it) from `cordis.patch.yml`;
2. remove the directory link:

```bash
# macOS / Linux
rm ~/.dsh/profiles/desktop/node_modules/@feiry-zz/dsh-ui-accent

# Windows (CMD)
rmdir "%USERPROFILE%\.dsh\profiles\desktop\node_modules\@feiry-zz\dsh-ui-accent"
```

Saved templates, template selections, colors and related data live in the browser's `localStorage` and survive uninstall; they come back on reinstall.

## License

[MIT](./LICENSE) © 2026 Feiry-zZ

Free to use, modify and redistribute, including commercially — just keep the copyright and license notice.
