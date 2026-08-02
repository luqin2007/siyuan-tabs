import {
    Plugin,
    Protyle,
    getFrontend,
    showMessage,
    Constants,
    Lute,
} from "siyuan";
import "./index.scss";

import { processTabs } from "./tabs";
import { SettingUtils } from "./libs/setting-utils";

// Base64 encoded tab icon (32x32 PNG)
const TAB_ICON_BASE64 = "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";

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
            html: `<div class="b3-list-item__first"><span class="b3-list-item__text">${this.i18n.insertTabs}</span><span class="b3-list-item__meta"><img src="data:image/png;base64,${TAB_ICON_BASE64}" style="width:20px;height:20px;vertical-align:middle"></span></div>`,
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