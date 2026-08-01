/**
 * Siyuan Tabs Plugin — Core Rendering Logic
 *
 * Processes super blocks with custom-tabs attribute and renders them
 * as tabbed interfaces. Each tab is defined by a paragraph block (title)
 * followed by a super block (content).
 *
 * IMPORTANT: This module does NOT move or re-parent any DOM elements.
 * Content blocks stay in their original positions in the DOM tree so that
 * SiYuan's editor can always find them. Only CSS classes are toggled.
 */

import { Protyle, fetchPost, Constants } from "siyuan";

// Lute is a global in SiYuan's runtime, not importable as a module
declare const Lute: {
    NewNodeID(): string;
};

// ============================================================================
// Types
// ============================================================================

export interface TabsConfig {
    position: 'top' | 'bottom' | 'left' | 'right';
    border: 'always' | 'hover' | 'none';
    borderColor: string;
    activeIndex: number;
}

interface TabInfo {
    title: string;
    titleElement: HTMLElement;
    contentElement: HTMLElement;
    navItem: HTMLElement;
}

// ============================================================================
// Defaults
// ============================================================================

const DEFAULT_CONFIG: TabsConfig = {
    position: 'top',
    border: 'hover',
    borderColor: '',
    activeIndex: 0,
};

// ============================================================================
// Public API
// ============================================================================

const TABS_VERSION = "2"; // Bump when DOM structure changes

/**
 * Main entry point. Called when a document is loaded or dynamic content is appended.
 * Finds all unprocessed or outdated tabs super blocks and renders them.
 */
export function processTabs(protyle: Protyle): void {
    const wysiwygElement = protyle.wysiwyg?.element;
    if (!wysiwygElement) return;

    // Process unrendered tabs AND tabs with outdated version
    const sbElements = wysiwygElement.querySelectorAll<HTMLElement>(
        '.sb[custom-tabs]:not([data-tabs-version="' + TABS_VERSION + '"])'
    );

    sbElements.forEach((sbElement) => {
        try {
            // Clean up any previous rendering artifacts
            cleanPreviousRender(sbElement);
            renderTabs(sbElement, protyle);
        } catch (e) {
            console.error('[siyuan-tabs] Failed to render tabs:', e);
        }
    });
}

// ============================================================================
// Rendering
// ============================================================================

/**
 * Clean up any artifacts from a previous render pass (old nav bars, wrapper divs).
 * This is needed when the plugin version changes and tabs need re-rendering.
 */
function cleanPreviousRender(sbElement: HTMLElement): void {
    // Remove old nav bars
    sbElement.querySelectorAll('.tabs-nav').forEach(el => el.remove());

    // Remove old wrapper divs (tabs-contents)
    sbElement.querySelectorAll('.tabs-contents').forEach(el => {
        // Move children back to the parent before removing the wrapper
        while (el.firstChild) {
            el.parentNode!.insertBefore(el.firstChild, el);
        }
        el.remove();
    });

    // Remove old tabs-content classes from content blocks
    sbElement.querySelectorAll('.tabs-content, .tabs-content-active').forEach(el => {
        el.classList.remove('tabs-content', 'tabs-content-active');
    });

    // Remove old title paragraph hiding
    sbElement.querySelectorAll('.tabs-title-paragraph').forEach(el => {
        el.classList.remove('tabs-title-paragraph');
    });

    // Remove old border classes
    ['tabs-border-always', 'tabs-border-hover', 'tabs-border-none'].forEach(cls => {
        sbElement.classList.remove(cls);
    });

    // Remove old version marker
    sbElement.removeAttribute('data-tabs-rendered');
    sbElement.removeAttribute('data-tabs-version');
}

/**
 * Render a single super block as a tabbed interface.
 * Does NOT move any DOM elements — only adds CSS classes and a nav bar.
 */
function renderTabs(sbElement: HTMLElement, protyle: Protyle): void {
    const config = readTabsConfig(sbElement);
    const tabs = parseTabInfos(sbElement);

    if (tabs.length < 2) {
        return;
    }

    // Build the tab navigation bar and insert it at the top of the super block
    const nav = buildTabsNav(sbElement, tabs, config);
    // Always prepend nav to the super block (protyle-attr position varies)
    if (sbElement.firstChild) {
        sbElement.insertBefore(nav, sbElement.firstChild);
    } else {
        sbElement.appendChild(nav);
    }

    // Hide title paragraphs and mark content blocks — no DOM movement
    tabs.forEach((tab, index) => {
        // Hide the title paragraph (its text is shown in the nav bar)
        tab.titleElement.classList.add('tabs-title-paragraph');

        // Mark content block as a tab content panel
        tab.contentElement.classList.add('tabs-content');
        if (index === config.activeIndex) {
            tab.contentElement.classList.add('tabs-content-active');
        }
        tab.contentElement.setAttribute('data-tab-index', String(index));
    });

    // Apply border class
    if (config.border !== 'none') {
        sbElement.classList.add(`tabs-border-${config.border}`);
    }

    // Apply border color if set
    if (config.borderColor) {
        sbElement.style.setProperty('--tabs-border-color', config.borderColor);
    }

// Observe title paragraph changes to keep nav bar in sync
    setupTitleObservers(sbElement, tabs);

    // Watch for editor re-renders that remove our nav bar
    setupDomObserver(sbElement, protyle);

    // Mark as rendered with version
    sbElement.setAttribute('data-tabs-version', TABS_VERSION);

    // Store the protyle reference for tab switching
    (sbElement as any).__tabsProtyle = protyle;
}

// ============================================================================
// Parsing
// ============================================================================

function readTabsConfig(sbElement: HTMLElement): TabsConfig {
    const position = (sbElement.getAttribute('custom-tabs') as TabsConfig['position']) || DEFAULT_CONFIG.position;
    const border = (sbElement.getAttribute('custom-tabs-border') as TabsConfig['border']) || DEFAULT_CONFIG.border;
    const borderColor = sbElement.getAttribute('custom-tabs-border-color') || DEFAULT_CONFIG.borderColor;
    const activeIndex = parseInt(sbElement.getAttribute('custom-tabs-active') || '0', 10) || 0;

    return { position, border, borderColor, activeIndex };
}

function parseTabInfos(sbElement: HTMLElement): TabInfo[] {
    const tabs: TabInfo[] = [];
    const children = Array.from(sbElement.children);

    const blockChildren = children.filter(
        child => !child.classList.contains('protyle-attr')
    );

    for (let i = 0; i < blockChildren.length - 1; i += 2) {
        const titleEl = blockChildren[i] as HTMLElement;
        const contentEl = blockChildren[i + 1] as HTMLElement;

        if (!isParagraph(titleEl) || !isSuperBlock(contentEl)) {
            continue;
        }

        const title = extractBlockText(titleEl);

        tabs.push({
            title: title || `Tab ${tabs.length + 1}`,
            titleElement: titleEl,
            contentElement: contentEl,
            navItem: null as any, // populated by buildTabsNav
        });
    }

    return tabs;
}

function isParagraph(el: HTMLElement): boolean {
    return el.getAttribute('data-type') === 'NodeParagraph';
}

function isSuperBlock(el: HTMLElement): boolean {
    return el.getAttribute('data-type') === 'NodeSuperBlock';
}

function extractBlockText(el: HTMLElement): string {
    const editable = el.querySelector('[contenteditable="true"]');
    if (editable) {
        return editable.textContent?.trim() || '';
    }
    return el.textContent?.trim() || '';
}

// ============================================================================
// Title Synchronization
// ============================================================================

/**
 * Observe title paragraph blocks for text changes and update the
 * corresponding nav item text. This keeps the nav bar in sync when
 * the user edits a tab title directly in the paragraph block.
 */
function setupTitleObservers(sbElement: HTMLElement, tabs: TabInfo[]): void {
    tabs.forEach((tab, index) => {
        const editable = tab.titleElement.querySelector('[contenteditable="true"]');
        if (!editable) return;

        const observer = new MutationObserver(() => {
            const newTitle = extractBlockText(tab.titleElement);
            const navItem = sbElement.querySelector<HTMLElement>(
                `.tabs-nav-item[data-tab-index="${index}"] .tabs-nav-item-md`
            );
            if (navItem && newTitle) {
                navItem.textContent = newTitle;
            }
        });

        observer.observe(editable, {
            characterData: true,
            childList: true,
            subtree: true,
        });
    });
}

/**
 * Watch the super block for structural changes. When the editor re-renders
 * the block (e.g. after editing content or adding/deleting tabs), it removes
 * our injected nav bar and CSS classes. This observer detects that and
 * re-renders the tabs.
 */
function setupDomObserver(sbElement: HTMLElement, protyle: Protyle): void {
    let reRenderTimeout: ReturnType<typeof setTimeout> | null = null;

    const observer = new MutationObserver(() => {
        if (reRenderTimeout) return;
        reRenderTimeout = setTimeout(() => {
            reRenderTimeout = null;
            const navMissing = !sbElement.querySelector('.tabs-nav');
            const hasUnprocessedBlocks = sbElement.querySelectorAll(
                '.sb[data-type="NodeSuperBlock"]:not(.tabs-content):not([custom-tabs])'
            ).length > 0;
            if (navMissing || hasUnprocessedBlocks) {
                cleanPreviousRender(sbElement);
                renderTabs(sbElement, protyle);
            }
        }, 150);
    });

    observer.observe(sbElement, {
        childList: true,
    });
}

// ============================================================================
// DOM Building
// ============================================================================

/**
 * Build the tab navigation bar and populate tab.navItem references.
 */
function buildTabsNav(
    sbElement: HTMLElement,
    tabs: TabInfo[],
    config: TabsConfig
): HTMLElement {
    const nav = document.createElement('div');
    nav.className = 'tabs-nav';

    const wrapper = document.createElement('div');
    wrapper.className = 'tabs-nav-item-wrapper';

    tabs.forEach((tab, index) => {
        const item = document.createElement('div');
        item.className = 'tabs-nav-item';
        if (index === config.activeIndex) {
            item.classList.add('tabs-nav-item-active');
        }
        item.setAttribute('data-tab-index', String(index));

        const md = document.createElement('div');
        md.className = 'tabs-nav-item-md';
        md.textContent = tab.title;

        item.appendChild(md);

        // Delete button (×) on each tab
        if (tabs.length > 1) {
            const delBtn = document.createElement('span');
            delBtn.className = 'tabs-nav-item-del';
            delBtn.textContent = '×';
            delBtn.title = 'Delete tab';
            delBtn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                console.log('[siyuan-tabs] Delete tab clicked, index:', index);
                deleteTab(sbElement, index);
            });
            item.appendChild(delBtn);
        }

        item.addEventListener('click', (e) => {
            handleTabClick(e, item);
        });

        wrapper.appendChild(item);
        tab.navItem = item;
    });

    nav.appendChild(wrapper);

    // Add tab button (+)
    const addBtn = document.createElement('span');
    addBtn.className = 'tabs-nav-add';
    addBtn.textContent = '+';
    addBtn.title = 'Add tab';
    addBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        console.log('[siyuan-tabs] Add tab clicked');
        addTab(sbElement, tabs.length);
    });
    nav.appendChild(addBtn);

    return nav;
}

// ============================================================================
// Tab Switching
// ============================================================================

function handleTabClick(event: MouseEvent, navItem: HTMLElement): void {
    event.preventDefault();
    event.stopPropagation();

    const index = parseInt(navItem.getAttribute('data-tab-index') || '0', 10);
    const sbElement = navItem.closest('.sb[custom-tabs]') as HTMLElement;
    if (!sbElement) return;

    switchTab(sbElement, index);
}

function switchTab(sbElement: HTMLElement, index: number): void {
    // Update nav items
    const navItems = sbElement.querySelectorAll<HTMLElement>('.tabs-nav-item');
    navItems.forEach((item, i) => {
        item.classList.toggle('tabs-nav-item-active', i === index);
    });

    // Update content blocks — they are the original super blocks with .tabs-content class
    const contentBlocks = sbElement.querySelectorAll<HTMLElement>(
        '.sb[data-type="NodeSuperBlock"].tabs-content'
    );
    contentBlocks.forEach((block, i) => {
        block.classList.toggle('tabs-content-active', i === index);
    });

    // Persist the active tab index
    persistActiveIndex(sbElement, index);
}

function persistActiveIndex(sbElement: HTMLElement, index: number): void {
    const nodeId = sbElement.getAttribute('data-node-id');
    if (!nodeId) return;

    const protyle = (sbElement as any).__tabsProtyle as Protyle | undefined;
    if (!protyle) return;

    fetchPost('/api/attr/setBlockAttrs', {
        id: nodeId,
        attrs: {
            'custom-tabs-active': String(index),
        },
    }, () => {
        // Attribute updated
    });
}

// ============================================================================
// Tab Management (Add / Delete)
// ============================================================================

function addTab(sbElement: HTMLElement, newIndex: number): void {
    const nodeId = sbElement.getAttribute('data-node-id');
    if (!nodeId) return;

    // Find all content blocks (super blocks that are child tabs)
    const allContentBlocks = Array.from(sbElement.querySelectorAll<HTMLElement>(
        ':scope > .sb[data-type="NodeSuperBlock"]'
    )).filter(el => !el.hasAttribute('custom-tabs'));

    const tabTitle = `Tab ${newIndex + 1}`;
    const tabContent = 'New tab content';

    const html = `<div data-node-id="${Lute.NewNodeID()}" data-type="NodeParagraph" class="p"><div contenteditable="true">${tabTitle}</div><div class="protyle-attr" contenteditable="false">${Constants.ZWSP}</div></div>` +
        `<div data-node-id="${Lute.NewNodeID()}" data-type="NodeSuperBlock" class="sb" data-sb-layout="row"><div class="protyle-attr" contenteditable="false">${Constants.ZWSP}</div><div data-node-id="${Lute.NewNodeID()}" data-type="NodeParagraph" class="p"><div contenteditable="true">${tabContent}</div><div class="protyle-attr" contenteditable="false">${Constants.ZWSP}</div></div></div>`;

    fetchPost('/api/block/appendBlock', {
        dataType: 'dom',
        data: html,
        parentID: nodeId,
    }, () => {
        // After server responds, wait for DOM update then re-render
        setTimeout(() => {
            const currentSb = document.querySelector(`[data-node-id="${nodeId}"]`) as HTMLElement;
            if (currentSb) {
                cleanPreviousRender(currentSb);
                renderTabs(currentSb, (currentSb as any).__tabsProtyle);
            }
        }, 200);
    });
}

function deleteTab(sbElement: HTMLElement, index: number): void {
    const nodeId = sbElement.getAttribute('data-node-id');
    if (!nodeId) return;

    // Parse tab infos fresh from the DOM
    const tabs = parseTabInfos(sbElement);
    if (index < 0 || index >= tabs.length) return;
    if (tabs.length <= 1) return;

    const tab = tabs[index];
    const titleId = tab.titleElement.getAttribute('data-node-id');
    const contentId = tab.contentElement.getAttribute('data-node-id');

    if (!titleId || !contentId) return;

    // Delete content first, then title
    fetchPost('/api/block/deleteBlock', { id: contentId }, () => {
        fetchPost('/api/block/deleteBlock', { id: titleId }, () => {
            // Update active index if needed
            const currentActive = parseInt(sbElement.getAttribute('custom-tabs-active') || '0', 10);
            if (currentActive >= index) {
                const newActive = Math.max(0, currentActive - 1);
                fetchPost('/api/attr/setBlockAttrs', {
                    id: nodeId,
                    attrs: { 'custom-tabs-active': String(newActive) },
                }, () => {});
            }
            // Re-render after DOM update
            setTimeout(() => {
                const currentSb = document.querySelector(`[data-node-id="${nodeId}"]`) as HTMLElement;
                if (currentSb) {
                    cleanPreviousRender(currentSb);
                    renderTabs(currentSb, (currentSb as any).__tabsProtyle);
                }
            }, 200);
        });
    });
}

// ============================================================================
// Public helpers
// ============================================================================

export function switchToTab(sbElement: HTMLElement, index: number): void {
    switchTab(sbElement, index);
}

export function getActiveTabIndex(sbElement: HTMLElement): number {
    const activeItem = sbElement.querySelector('.tabs-nav-item-active');
    if (activeItem) {
        return parseInt(activeItem.getAttribute('data-tab-index') || '0', 10);
    }
    return 0;
}

export function getTabCount(sbElement: HTMLElement): number {
    return sbElement.querySelectorAll('.tabs-nav-item').length;
}