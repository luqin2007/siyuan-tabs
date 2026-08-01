import {
    Plugin,
    Protyle,
    getFrontend,
    showMessage,
    Constants,
} from "siyuan";
import "./index.scss";

import { processTabs } from "./tabs";
import { SettingUtils } from "./libs/setting-utils";

const STORAGE_NAME = "tabs-config";

export default class TabsPlugin extends Plugin {

    private isMobile: boolean;
    private settingUtils: SettingUtils;

    async onload() {
        const frontEnd = getFrontend();
        this.isMobile = frontEnd === "mobile" || frontEnd === "browser-mobile";

        // Listen for protyle load events to process tabs
        this.eventBus.on("loaded-protyle-static", (event: CustomEvent) => {
            const protyle = event.detail?.protyle as Protyle;
            if (protyle) {
                processTabs(protyle);
            }
        });

        this.eventBus.on("loaded-protyle-dynamic", (event: CustomEvent) => {
            const protyle = event.detail?.protyle as Protyle;
            if (protyle) {
                processTabs(protyle);
            }
        });

        // Register slash command to create tabs
        this.protyleSlash = [{
            filter: [
                "tabs",
                "标签页",
                "bqy",
                "insert tabs",
                "插入标签页",
            ],
            html: `<div class="b3-list-item__first"><span class="b3-list-item__text">${this.i18n.insertTabs}</span><span class="b3-list-item__meta">📑</span></div>`,
            id: "insertTabs",
            callback: (protyle: Protyle) => {
                this.createTabs(protyle);
            },
        }];

        // Initialize settings
        this.settingUtils = new SettingUtils({
            plugin: this,
            name: STORAGE_NAME,
        });

        this.settingUtils.addItem({
            key: "defaultTabsPosition",
            value: "top",
            type: "select",
            title: this.i18n.defaultTabsPosition,
            description: this.i18n.defaultTabsPositionDesc,
            options: {
                "top": this.i18n.positionTop,
                "bottom": this.i18n.positionBottom,
                "left": this.i18n.positionLeft,
                "right": this.i18n.positionRight,
            },
        });

        this.settingUtils.addItem({
            key: "defaultTabsBorder",
            value: "hover",
            type: "select",
            title: this.i18n.defaultTabsBorder,
            description: this.i18n.defaultTabsBorderDesc,
            options: {
                "always": this.i18n.borderAlways,
                "hover": this.i18n.borderHover,
                "none": this.i18n.borderNone,
            },
        });

        this.settingUtils.addItem({
            key: "defaultTabsBorderColor",
            value: "",
            type: "textinput",
            title: this.i18n.defaultTabsBorderColor,
            description: this.i18n.defaultTabsBorderColorDesc,
        });

        this.settingUtils.addItem({
            key: "Hint",
            value: "",
            type: "hint",
            title: this.i18n.hintTitle,
            description: this.i18n.hintDesc,
        });
    }

    onLayoutReady() {
        // Load persisted settings
        this.settingUtils.load().catch(e => {
            console.error(`[${this.name}] Error loading settings:`, e);
        });
    }

    async onunload() {
        this.eventBus.off("loaded-protyle-static", undefined);
        this.eventBus.off("loaded-protyle-dynamic", undefined);
    }

    /**
     * Create a tabs super block at the current cursor position.
     */
    private createTabs(protyle: Protyle) {
        try {
            // Get default settings
            const position = this.settingUtils.get("defaultTabsPosition") || "top";
            const border = this.settingUtils.get("defaultTabsBorder") || "hover";
            const borderColor = this.settingUtils.get("defaultTabsBorderColor") || "";

            // Build the HTML for a tabs super block with two example tabs
            const tabId1 = Lute.NewNodeID();
            const tabId2 = Lute.NewNodeID();
            const sbId = Lute.NewNodeID();

            const tab1Title = this.i18n.tabTitle1 || "Tab 1";
            const tab2Title = this.i18n.tabTitle2 || "Tab 2";
            const tab1Content = this.i18n.tabContent1 || "Content of Tab 1";
            const tab2Content = this.i18n.tabContent2 || "Content of Tab 2";

            const attrs = [
                `custom-tabs="${position}"`,
                `custom-tabs-border="${border}"`,
                `custom-tabs-active="0"`,
            ];
            if (borderColor) {
                attrs.push(`custom-tabs-border-color="${borderColor}"`);
            }
            const attrsStr = attrs.join(" ");

            const html = `<div data-node-id="${sbId}" data-type="NodeSuperBlock" class="sb" ${attrsStr}>` +
                `<div class="protyle-attr" contenteditable="false">${Constants.ZWSP}</div>` +
                `<div data-node-id="${tabId1}" data-type="NodeParagraph" class="p"><div contenteditable="true">${tab1Title}</div><div class="protyle-attr" contenteditable="false">${Constants.ZWSP}</div></div>` +
                `<div data-node-id="${Lute.NewNodeID()}" data-type="NodeSuperBlock" class="sb" data-sb-layout="row">` +
                `<div class="protyle-attr" contenteditable="false">${Constants.ZWSP}</div>` +
                `<div data-node-id="${Lute.NewNodeID()}" data-type="NodeParagraph" class="p"><div contenteditable="true">${tab1Content}</div><div class="protyle-attr" contenteditable="false">${Constants.ZWSP}</div></div>` +
                `</div>` +
                `<div data-node-id="${tabId2}" data-type="NodeParagraph" class="p"><div contenteditable="true">${tab2Title}</div><div class="protyle-attr" contenteditable="false">${Constants.ZWSP}</div></div>` +
                `<div data-node-id="${Lute.NewNodeID()}" data-type="NodeSuperBlock" class="sb" data-sb-layout="row">` +
                `<div class="protyle-attr" contenteditable="false">${Constants.ZWSP}</div>` +
                `<div data-node-id="${Lute.NewNodeID()}" data-type="NodeParagraph" class="p"><div contenteditable="true">${tab2Content}</div><div class="protyle-attr" contenteditable="false">${Constants.ZWSP}</div></div>` +
                `</div>` +
                `</div>`;

            protyle.insert(html);
        } catch (error) {
            console.error(`[${this.name}] Failed to create tabs:`, error);
            showMessage(`[${this.name}] Failed to create tabs`);
        }
    }
}