/**
 * Siyuan Tabs Plugin — Core Rendering Logic
 *
 * Processes super blocks with custom-tabs attribute and renders them
 * as tabbed interfaces. Each tab is defined by a paragraph block (title)
 * followed by a super block (content).
 */

import { Protyle, fetchPost } from "siyuan";

// ============================================================================
// Types
// ============================================================================

export interface TabsConfig {
    position: 'top' | 'bottom' | 'left' | 'right';
    border: 'always' | 'hover' | 'none';
    borderColor: string;
    activeIndex: number;
}

export interface TabInfo {
    title: string;
    titleElement: HTMLElement;
    contentElement: HTMLElement;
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
 */
function renderTabs(sbElement: HTMLElement, protyle: Protyle): void {
    const config = readTabsConfig(sbElement);
    const tabs = parseTabInfos(sbElement);

    if (tabs.length < 2) {
        // Need at least 2 tabs for a meaningful tabbed interface
        return;
    }

    // Build the tab navigation bar
    const titles = tabs.map(t => t.title);
    const nav = buildTabsNav(titles, config);

    // Build the contents wrapper
    const contents = buildTabsContents(sbElement, tabs, config);

    // Insert the navigation bar and contents wrapper
    // The nav goes before the contents, replacing the title paragraphs
    sbElement.insertBefore(nav, tabs[0].titleElement);

    // Hide the title paragraphs
    tabs.forEach(tab => {
        tab.titleElement.classList.add('tabs-title-paragraph');
    });

    // Apply border class
    sbElement.classList.add(`tabs-border-${config.border}`);

    // Apply border color if set
    if (config.borderColor) {
        sbElement.style.setProperty('--tabs-border-color', config.borderColor);
    }

    // Mark as rendered with version
    sbElement.setAttribute('data-tabs-version', TABS_VERSION);

    // Store the protyle reference for tab switching
    (sbElement as any).__tabsProtyle = protyle;
}

// ============================================================================
// Parsing
// ============================================================================

/**
 * Read the tabs configuration from the super block's attributes.
 */
function readTabsConfig(sbElement: HTMLElement): TabsConfig {
    const position = (sbElement.getAttribute('custom-tabs') as TabsConfig['position']) || DEFAULT_CONFIG.position;
    const border = (sbElement.getAttribute('custom-tabs-border') as TabsConfig['border']) || DEFAULT_CONFIG.border;
    const borderColor = sbElement.getAttribute('custom-tabs-border-color') || DEFAULT_CONFIG.borderColor;
    const activeIndex = parseInt(sbElement.getAttribute('custom-tabs-active') || '0', 10) || 0;

    return { position, border, borderColor, activeIndex };
}

/**
 * Parse the super block's child elements to extract tab information.
 * Child elements are expected in pairs: [paragraph (title), super block (content)].
 */
function parseTabInfos(sbElement: HTMLElement): TabInfo[] {
    const tabs: TabInfo[] = [];
    const children = Array.from(sbElement.children);

    // Skip the protyle-attr element (attribute display area)
    const blockChildren = children.filter(
        child => !child.classList.contains('protyle-attr')
    );

    // Process in pairs: [title paragraph, content super block]
    for (let i = 0; i < blockChildren.length - 1; i += 2) {
        const titleEl = blockChildren[i] as HTMLElement;
        const contentEl = blockChildren[i + 1] as HTMLElement;

        // Validate: title must be a paragraph, content must be a super block
        if (!isParagraph(titleEl) || !isSuperBlock(contentEl)) {
            continue;
        }

        // Extract title text from the paragraph's content
        const title = extractBlockText(titleEl);

        tabs.push({
            title: title || `Tab ${tabs.length + 1}`,
            titleElement: titleEl,
            contentElement: contentEl,
        });
    }

    return tabs;
}

/**
 * Check if a DOM element is a paragraph block.
 */
function isParagraph(el: HTMLElement): boolean {
    return el.getAttribute('data-type') === 'NodeParagraph';
}

/**
 * Check if a DOM element is a super block (and NOT a tabs container itself).
 */
function isSuperBlock(el: HTMLElement): boolean {
    return el.getAttribute('data-type') === 'NodeSuperBlock';
}

/**
 * Extract the plain text content from a paragraph block's DOM element.
 */
function extractBlockText(el: HTMLElement): string {
    // In SiYuan's editor, the text content is in a [contenteditable] element
    const editable = el.querySelector('[contenteditable="true"]');
    if (editable) {
        return editable.textContent?.trim() || '';
    }
    // Fallback: use the element's text content
    return el.textContent?.trim() || '';
}

// ============================================================================
// DOM Building
// ============================================================================

/**
 * Build the tab navigation bar DOM element.
 */
function buildTabsNav(titles: string[], config: TabsConfig): HTMLElement {
    const nav = document.createElement('div');
    nav.className = 'tabs-nav';

    const wrapper = document.createElement('div');
    wrapper.className = 'tabs-nav-item-wrapper';

    titles.forEach((title, index) => {
        const item = document.createElement('div');
        item.className = 'tabs-nav-item';
        if (index === config.activeIndex) {
            item.classList.add('tabs-nav-item-active');
        }
        item.setAttribute('data-tab-index', String(index));

        const md = document.createElement('div');
        md.className = 'tabs-nav-item-md';
        md.textContent = title;

        item.appendChild(md);
        item.addEventListener('click', (e) => {
            handleTabClick(e, item);
        });

        wrapper.appendChild(item);
    });

    nav.appendChild(wrapper);
    return nav;
}

/**
 * Build the contents wrapper that holds all tab content panels.
 */
function buildTabsContents(
    sbElement: HTMLElement,
    tabs: TabInfo[],
    config: TabsConfig
): HTMLElement {
    const contents = document.createElement('div');
    contents.className = 'tabs-contents';

    tabs.forEach((tab, index) => {
        const contentPanel = document.createElement('div');
        contentPanel.className = 'tabs-content';
        if (index === config.activeIndex) {
            contentPanel.classList.add('tabs-content-active');
        }
        contentPanel.setAttribute('data-tab-index', String(index));

        // Move the content super block into this panel
        contentPanel.appendChild(tab.contentElement);

        contents.appendChild(contentPanel);
    });

    // Insert the contents wrapper after the last tab's title element
    // (titles are still in the DOM, contents will be inserted after)
    const lastTitle = tabs[tabs.length - 1].titleElement;
    lastTitle.insertAdjacentElement('afterend', contents);

    return contents;
}

// ============================================================================
// Tab Switching
// ============================================================================

/**
 * Handle a tab click event.
 */
function handleTabClick(event: MouseEvent, navItem: HTMLElement): void {
    event.preventDefault();
    event.stopPropagation();

    const index = parseInt(navItem.getAttribute('data-tab-index') || '0', 10);
    const sbElement = navItem.closest('.sb[custom-tabs]') as HTMLElement;
    if (!sbElement) return;

    switchTab(sbElement, index);
}

/**
 * Switch to the specified tab index.
 */
function switchTab(sbElement: HTMLElement, index: number): void {
    // Update nav items
    const navItems = sbElement.querySelectorAll<HTMLElement>('.tabs-nav-item');
    navItems.forEach((item, i) => {
        if (i === index) {
            item.classList.add('tabs-nav-item-active');
        } else {
            item.classList.remove('tabs-nav-item-active');
        }
    });

    // Update content panels
    const contentPanels = sbElement.querySelectorAll<HTMLElement>('.tabs-content');
    contentPanels.forEach((panel, i) => {
        if (i === index) {
            panel.classList.add('tabs-content-active');
        } else {
            panel.classList.remove('tabs-content-active');
        }
    });

    // Persist the active tab index via the block attribute API
    persistActiveIndex(sbElement, index);
}

/**
 * Persist the active tab index to the block's attributes.
 */
function persistActiveIndex(sbElement: HTMLElement, index: number): void {
    const nodeId = sbElement.getAttribute('data-node-id');
    if (!nodeId) return;

    const protyle = (sbElement as any).__tabsProtyle as Protyle | undefined;
    if (!protyle) return;

    // Use the SiYuan API to update the block attribute
    fetchPost('/api/attr/setBlockAttrs', {
        id: nodeId,
        attrs: {
            'custom-tabs-active': String(index),
        },
    }, () => {
        // Attribute updated — no need to do anything, the DOM is already updated
    });
}

// ============================================================================
// Public helpers
// ============================================================================

/**
 * Switch to a specific tab on a tabs super block.
 * Can be called externally.
 */
export function switchToTab(sbElement: HTMLElement, index: number): void {
    switchTab(sbElement, index);
}

/**
 * Get the current active tab index.
 */
export function getActiveTabIndex(sbElement: HTMLElement): number {
    const activeItem = sbElement.querySelector('.tabs-nav-item-active');
    if (activeItem) {
        return parseInt(activeItem.getAttribute('data-tab-index') || '0', 10);
    }
    return 0;
}

/**
 * Get the number of tabs in a tabs super block.
 */
export function getTabCount(sbElement: HTMLElement): number {
    return sbElement.querySelectorAll('.tabs-nav-item').length;
}