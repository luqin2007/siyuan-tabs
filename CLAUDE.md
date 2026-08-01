# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is a **SiYuan note-taking app plugin** template using **Vite + Svelte 4 + TypeScript**. It supports both **frontend plugins** (UI extensions running in the SiYuan browser/Electron environment) and **kernel plugins** (sandboxed goja JavaScript running in the SiYuan kernel process). The template is based on [siyuan/plugin-sample](https://github.com/siyuan-note/plugin-sample) v0.4.1 with selected updates from newer releases.

## Commands

```bash
pnpm run dev           # Watch-build both frontend and kernel entries into dev/
pnpm run build         # Production build into dist/ + package.zip
pnpm run make-link     # Create symlink from dev/ to SiYuan's plugins directory
pnpm run make-install  # Build and copy to SiYuan plugins directory
```

## Build Architecture

The build system is a **dual-entry Vite build** controlled by the `VITE_BUILD_TARGET` environment variable:

| Env | Source | Output | Runtime |
|-----|--------|--------|---------|
| `VITE_BUILD_TARGET=app` (default) | `src/index.ts` | `index.js` (CJS) | SiYuan frontend plugin environment |
| `VITE_BUILD_TARGET=kernel` | `src/kernel.ts` | `kernel.js` (IIFE) | goja JS runtime in SiYuan kernel |

Both targets are built sequentially by `pnpm run dev`/`pnpm run build` using `run-p`/`run-s` respectively.

- **Dev mode** (`NODE_ENV=development`): outputs to `dev/`, enables inline sourcemaps and livereload. The `make-link` script creates a symlink from `dev/` to the SiYuan plugins directory so changes are picked up live.
- **Prod mode** (`NODE_ENV=production`): outputs to `dist/`, cleans up YAML/md files, and creates `package.zip`.

The `siyuan` and `process` modules are **externalized** in the frontend build — they are provided by the SiYuan runtime. The kernel build has no externals.

## Source Architecture

```
src/
├── index.ts              # Frontend plugin entry — exports a class extending Plugin
├── kernel.ts             # Kernel plugin entry — uses global `siyuan` object
├── api.ts                # Typed wrappers for SiYuan HTTP API endpoints
├── index.scss            # Empty by default, add plugin styles here
├── hello.svelte          # Example Svelte component (shows Protyle editor, API calls)
├── setting-example.svelte # Example settings panel using SettingPanel component
├── types/
│   ├── index.d.ts        # Core SiYuan type aliases (Block, Notebook, DocumentId, etc.)
│   └── api.d.ts          # API response type interfaces
└── libs/
    ├── index.d.ts         # Setting item type definitions (ISettingItem, ISettingUtilsItem)
    ├── setting-utils.ts   # SettingUtils class — typed settings persistence helper
    ├── dialog.ts          # Dialog helpers (inputDialog, confirmDialog, svelteDialog)
    ├── const.ts           # BlockType→NodeType mappings and icon definitions
    ├── promise-pool.ts    # PromiseLimitPool — concurrent promise executor
    └── components/
        ├── setting-panel.svelte  # Reusable grouped settings panel
        ├── b3-typography.svelte  # Typography helper
        └── Form/
            ├── index.ts
            ├── form-wrap.svelte
            └── form-input.svelte
```

### Frontend Plugin (`src/index.ts`)

The default export is a class extending `Plugin` from `siyuan`. Key lifecycle hooks:

- `onload()` — Register commands, docks, tabs, settings, slash commands, protyle toolbar items, event bus listeners, and kernel RPC bindings
- `onLayoutReady()` — Add top bar buttons, status bar items, load persisted settings
- `onunload()` — Unbind RPC listeners, clean up event bus subscriptions
- `uninstall()` — Remove plugin data

The plugin uses `this.data[STORAGE_NAME]` for runtime config and `this.settingUtils` (from `SettingUtils`) for persistent user settings via `loadData()`/`saveData()`.

### Kernel Plugin (`src/kernel.ts`)

Runs in a sandboxed goja JavaScript runtime inside the SiYuan kernel. The global `siyuan` object provides all kernel APIs. Key capabilities:

- **Lifecycle**: `siyuan.plugin.lifecycle.onload`, `onrunning`, `onunload`
- **RPC**: `siyuan.rpc.bind()` / `siyuan.rpc.broadcast()` — frontend-to-kernel communication
- **Storage**: `siyuan.storage.get/put/remove` — scoped per-plugin persistence
- **HTTP**: `siyuan.server.private.http.handler` — authenticated private HTTP endpoint at `/plugin/private/<name>/*`
- **Logging**: `siyuan.logger.info/warn/error`

The kernel plugin has **no DOM, no Node.js APIs, no browser globals**. It cannot `require()` or access SiYuan's Go internals.

### API Wrappers (`src/api.ts`)

Typed wrapper functions for SiYuan's HTTP API endpoints (`/api/notebook/*`, `/api/block/*`, `/api/filetree/*`, `/api/attr/*`, `/api/query/sql`, `/api/file/*`, `/api/export/*`, `/api/notification/*`, etc.). Use `fetchSyncPost` or `fetchPost` from `siyuan` for all API calls.

### Settings System

`SettingUtils` (in `src/libs/setting-utils.ts`) provides a typed settings persistence layer. Usage pattern:

1. Create `new SettingUtils({ plugin: this, name: "storage-key" })`
2. Add items with `addItem({ key, value, type, title, description, ... })`
3. Supported types: `checkbox`, `select`, `textinput`, `textarea`, `number`, `slider`, `button`, `hint`, `custom`
4. Call `load()` to hydrate from persisted storage
5. Use `get(key)`, `set(key, value)`, `take(key)`, `takeAndSave(key)` for value access

## Internationalization

I18n files live in `public/i18n/`. The system supports both JSON and YAML:

- **JSON**: `public/i18n/en.json`, `public/i18n/zh-CN.json` — used directly
- **YAML**: The custom `yaml-plugin.js` Vite plugin converts `public/i18n/*.yaml` to JSON at build time, output to `dev/i18n/` or `dist/i18n/`

In code, use `this.i18n.key` to access translated strings. At minimum, support English and Simplified Chinese.

## Plugin Metadata

`plugin.json` defines the plugin's identity. Key fields:

- `name` — must match the repo name and be globally unique
- `minAppVersion` — "3.7.0" for kernel plugin support
- `kernels` — platforms where the kernel plugin runs
- `backends` / `frontends` — platform support declarations
- `displayName`, `description`, `readme` — support i18n via `{ "default": "...", "zh-CN": "..." }`
- `disabledInPublish: true` — prevents marketplace publishing (template default; remove for real plugins)

## Package Output

A release `package.zip` must contain: `i18n/*`, `icon.png` (160×160), `index.css`, `index.js`, `kernel.js`, `plugin.json`, `preview.png` (1024×768), `README*.md`.

## Development Workflow

1. `pnpm i` to install dependencies
2. `pnpm run make-link` to symlink `dev/` into the SiYuan plugins directory
3. `pnpm run dev` for watch mode
4. Enable the plugin in SiYuan's marketplace
5. `pnpm run build` for production package.zip

## File I/O Rules

Plugins must use the kernel API (`/api/file/*`) for reading/writing files under the `data` directory. Never call `fs` or other Node.js/Electron APIs directly — it can cause data loss during sync.