// ==UserScript==
// @name         Google AI Studio — Claude 暖纸与暗黑双主题
// @namespace    local.aistudio.claude-theme
// @version      2.2.1
// @description  Claude 风格暖纸与暗黑双主题、View Transition 真正渐进扩散动画（可调速 0.1x~2.0x）、居中极简首页、右侧贴边滑动条与全宽左右留白可滚、安卓手机端触控与小屏布局适配、自动同步原生主题设置、可自定义启动默认主题。
// @match        https://aistudio.google.com/*
// @grant        GM_registerMenuCommand
// @grant        GM_getValue
// @grant        GM_setValue
// @run-at       document-start
// @noframes
// @license      MIT
// @homepageURL  https://github.com/fisherbio/aistudio-claude-userscripts
// @supportURL   https://github.com/fisherbio/aistudio-claude-userscripts/issues
// @downloadURL  https://raw.githubusercontent.com/fisherbio/aistudio-claude-userscripts/main/aistudio-claude-theme.user.js
// @updateURL    https://raw.githubusercontent.com/fisherbio/aistudio-claude-userscripts/main/aistudio-claude-theme.user.js
// ==/UserScript==

(function () {
    'use strict';

    const KEY_THEME = 'claude_studio_theme';
    const KEY_DEFAULT_THEME = 'claude_studio_default_theme';
    const KEY_ANIM_SPEED = 'claude_studio_anim_speed';
    const KEY_CHAT_WIDTH = 'claude_studio_chat_width';
    const KEY_READING_FONT = 'claude_studio_reading_font';
    const BASE_DURATION = 520; // 1.0x 基准时长 520ms

    // 兼容桌面与安卓各类油猴/轻量脚本管理器（GM_getValue 不可用或抛错时自动回退 localStorage）
    function readPref(key, fallback) {
        try {
            if (typeof GM_getValue === 'function') {
                const v = GM_getValue(key, undefined);
                if (v !== undefined && v !== null) return v;
            }
        } catch (_) {}
        try {
            const raw = window.localStorage.getItem(key);
            if (raw !== null) return raw;
        } catch (_) {}
        return fallback;
    }

    function writePref(key, value) {
        try {
            if (typeof GM_setValue === 'function') {
                GM_setValue(key, value);
            }
        } catch (_) {}
        try {
            window.localStorage.setItem(key, String(value));
        } catch (_) {}
    }

    // 读取启动默认主题（用户设定为准，新标签页或刷新统一生效）
    let configuredDefault = readPref(KEY_DEFAULT_THEME, 'dark');
    if (!['dark', 'light'].includes(configuredDefault)) configuredDefault = 'dark';

    let currentTheme = configuredDefault;

    let animSpeed = Number(readPref(KEY_ANIM_SPEED, 1.0)) || 1.0;

    let chatWidth = String(readPref(KEY_CHAT_WIDTH, '960px') || '960px');

    let readingFont = readPref(KEY_READING_FONT, 'serif');
    if (!['serif', 'sans'].includes(readingFont)) readingFont = 'serif';

    let enabled = true;
    let isThemeTransitioning = false;
    let activeThemeTransition = null;

    // 安全兼容 Google AI Studio 的 Trusted Types CSP 策略，防止 innerHTML 被拦截抛出异常
    const ttPolicy = (typeof window.trustedTypes !== 'undefined' && window.trustedTypes?.createPolicy)
        ? (window.trustedTypes.defaultPolicy || (() => {
            try {
                return window.trustedTypes.createPolicy('claude-theme-policy', { createHTML: s => s });
            } catch (_) {
                try {
                    return window.trustedTypes.createPolicy('default', { createHTML: s => s });
                } catch (_) {
                    return null;
                }
            }
        })())
        : null;

    function setSafeHTML(element, htmlString) {
        if (!element) return;
        if (ttPolicy) {
            element.innerHTML = ttPolicy.createHTML(htmlString);
        } else {
            element.innerHTML = htmlString;
        }
    }

    // Apply the native math CSS, not just a preload hint. AI Studio treats an
    // existing link for this URL as loaded; a preload-only link left MathML and
    // the visual KaTeX layer both visible. Keep native JS loading untouched.
    function ensureNativeMathStylesheet() {
        if (!/^\/prompts(?:\/|$)/.test(location.pathname)) return;
        const host = document.head || document.documentElement;
        if (!host) return;
        const href = 'https://www.gstatic.com/external_hosted/katex/dist/katex.min.css';
        const existing = document.querySelector(`link[href="${href}"]`);
        if (existing) {
            if (existing.rel === 'preload' && existing.as === 'style') {
                existing.rel = 'stylesheet';
                existing.removeAttribute('as');
            }
            return;
        }
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = href;
        host.appendChild(link);
    }
    ensureNativeMathStylesheet();

    const css = String.raw`
/* ===== Warm paper and charcoal: distinct canvas, sidebar and raised surfaces ===== */
html[data-claude-studio] {
  color-scheme: light;
  --cs-chat-width: 960px;
  --cs-bg: #FAF9F5;
  --cs-sidebar-bg: #F4F3EE;
  --cs-surface: #FFFFFF;
  --cs-soft: #F0EEE6;
  --cs-user-bg: #F0EEE6;
  --cs-text: #141413;
  --cs-muted: #6F675D;
  --cs-border: rgba(31, 30, 29, .14);
  --cs-border-soft: rgba(31, 30, 29, .10);
  --cs-border-focus: rgba(31, 30, 29, .28);
  --cs-brand: #D97757;
  --cs-accent: var(--cs-brand);
  --cs-accent-soft: #D97757;
  --cs-accent-text: #A95036;
  --cs-action-fill: #A95036;
  --cs-code: #8A3F27;
  --cs-code-bg: #F1EEE8;
  --cs-input-bg: #FFFFFF;
  --cs-placeholder: #7A7266;
  --cs-welcome-heading: #302D28;
  --cs-starter-border: rgba(31, 30, 29, .14);
  --cs-shadow: 0 4px 16px rgba(31, 30, 29, .035), 0 1px 3px rgba(31, 30, 29, .045);
  --cs-shadow-hover: 0 6px 22px rgba(31, 30, 29, .055), 0 1px 4px rgba(31, 30, 29, .055);
  --cs-selection: #D9775733;
  --cs-ui: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
  --cs-reading-serif: Charter, "Iowan Old Style", Georgia, "Source Han Serif SC", "Noto Serif CJK SC", "Songti SC", "STSong", serif;
  --cs-reading: var(--cs-reading-serif);
  --color-v3-accent-1: var(--cs-accent);
  background: var(--cs-bg) !important;
  color: var(--cs-text) !important;
}
html[data-claude-studio][data-cs-font="sans"] { --cs-reading: var(--cs-ui); }
html[data-claude-studio][data-cs-theme="dark"] {
  color-scheme: dark;
  --cs-bg: #262624;
  --cs-sidebar-bg: #1F1E1D;
  --cs-surface: #30302E;
  --cs-soft: #3A3A37;
  --cs-user-bg: #191918;
  --cs-text: #ECEAE4;
  --cs-muted: #9E988F;
  --cs-border: rgba(236, 234, 228, .14);
  --cs-border-soft: rgba(236, 234, 228, .08);
  --cs-border-focus: rgba(236, 234, 228, .28);
  --cs-accent-text: #E08264;
  --cs-action-fill: #A95036;
  --cs-code: #E08264;
  --cs-code-bg: #292927;
  --cs-input-bg: #30302E;
  --cs-placeholder: #9E988F;
  --cs-welcome-heading: #ECEAE4;
  --cs-starter-border: rgba(236, 234, 228, .14);
  --cs-shadow: 0 4px 16px rgba(0, 0, 0, .12), 0 1px 3px rgba(0, 0, 0, .16);
  --cs-shadow-hover: 0 6px 22px rgba(0, 0, 0, .18), 0 1px 4px rgba(0, 0, 0, .16);
  --cs-selection: #D9775755;
}

/* Material 与 Shadow DOM 主题映射 */
html[data-claude-studio],
html[data-claude-studio] :is(app-root, ms-app, ms-navbar-v2, ms-right-side-panel, ms-run-settings, ms-prompt-renderer, ms-chat-turn, ms-chunk-editor, ms-prompt-box, .cdk-overlay-container) {
  --mat-sys-background: var(--cs-bg) !important;
  --mat-sys-on-background: var(--cs-text) !important;
  --mat-sys-surface: var(--cs-surface) !important;
  --mat-sys-surface-dim: var(--cs-bg) !important;
  --mat-sys-surface-container-lowest: var(--cs-input-bg) !important;
  --mat-sys-surface-container-low: var(--cs-surface) !important;
  --mat-sys-surface-container: var(--cs-surface) !important;
  --mat-sys-surface-container-high: var(--cs-soft) !important;
  --mat-sys-surface-container-highest: var(--cs-soft) !important;
  --mat-sys-on-surface: var(--cs-text) !important;
  --mat-sys-on-surface-variant: var(--cs-muted) !important;
  --mat-sys-outline: var(--cs-border) !important;
  --mat-sys-outline-variant: var(--cs-border-soft) !important;
  --mat-sys-primary: var(--cs-accent) !important;
  --mat-sys-on-primary: #fff !important;
  --mdc-theme-background: var(--cs-bg) !important;
  --mdc-theme-on-background: var(--cs-text) !important;
  --mdc-theme-surface: var(--cs-surface) !important;
  --mdc-theme-on-surface: var(--cs-text) !important;
  --mdc-theme-primary: var(--cs-accent) !important;
  --mdc-theme-on-primary: #fff !important;
}

/* 核心布局与容器覆盖 */
/* Native body.dark-theme declares its own scheme and v3 tokens. Keep the
   native classes/state intact; inherit our selected scheme and map its roles
   at the same body scope so light-dark() also works inside overlay dialogs. */
html[data-claude-studio] body {
  color-scheme: inherit !important;
  --color-v3-text: var(--cs-text) !important;
  --color-v3-text-var: var(--cs-muted) !important;
  --color-v3-text-link: var(--cs-accent-text) !important;
  --color-v3-surface: var(--cs-bg) !important;
  --color-v3-surface-container: var(--cs-surface) !important;
  --color-v3-dialog-surface: var(--cs-surface) !important;
  --color-v3-surface-container-high: var(--cs-soft) !important;
  --color-v3-surface-container-highest: var(--cs-soft) !important;
  --color-v3-surface-left-nav: var(--cs-sidebar-bg) !important;
  --color-v3-outline: var(--cs-border) !important;
  --color-v3-dialog-border: var(--cs-border) !important;
  --color-v3-surface-left-nav-border: var(--cs-border-soft) !important;
  --color-v3-outline-accent: var(--cs-accent-text) !important;
  --color-v3-accent-7: var(--cs-accent-text) !important;
  --color-v3-accent-light-7: var(--cs-selection) !important;
  --color-v3-button-container-accent: var(--cs-soft) !important;
  --color-v3-button-container-accent-hover: var(--cs-selection) !important;
  background: var(--cs-bg) !important;
  color: var(--cs-text) !important;
  font-family: var(--cs-ui) !important;
}
html[data-claude-studio] :is(app-root, ms-app, .banner-and-app-container, .makersuite-layout, .layout-wrapper, .layout-main, ms-prompt-renderer, ms-chunk-editor, .chunk-editor-main, .chat-container, .chat-view-container) { background: var(--cs-bg) !important; color: var(--cs-text) !important; }
html[data-claude-studio] :is(button, input, textarea, select) { font-family: var(--cs-ui) !important; }
html[data-claude-studio] :is(button, a, input, textarea):focus-visible { outline: 2px solid var(--cs-accent-soft) !important; outline-offset: 3px; }
html[data-claude-studio] ::selection { background: var(--cs-selection); }

/* Native navigation hierarchy: section labels stay quiet, only controls round. */
html[data-claude-studio] :is(ms-navbar-v2, ms-side-nav, mat-sidenav, .mat-drawer) {
  background: var(--cs-sidebar-bg) !important;
  border-right: 1px solid var(--cs-border-soft) !important;
  box-shadow: none !important;
}
html[data-claude-studio] ms-navbar-v2 :is(.nav-content, .navbar-header) {
  background: var(--cs-sidebar-bg) !important;
  color: var(--cs-text) !important;
}
html[data-claude-studio] ms-navbar-v2 .section-header {
  color: var(--cs-muted) !important;
  font: 500 12px/1.5 var(--cs-ui) !important;
}
html[data-claude-studio] :is(ms-navbar-v2, ms-side-nav) .nav-content :is(a, button) {
  color: var(--cs-text) !important;
  border-radius: 8px !important;
}
html[data-claude-studio] :is(ms-navbar-v2, ms-side-nav) :is(a, button):hover,
html[data-claude-studio] ms-navbar-v2 a.playground-link.active-override {
  background: var(--cs-soft) !important;
}
html[data-claude-studio] :is(ms-navbar-v2, ms-side-nav) a[href="/prompts/new_chat"] {
  font-family: var(--cs-ui) !important;
  font-weight: 500;
}

/* The native promo wrapper and its animated pseudo-element both paint a
   conic glow. Keep the existing link and hit area, with one matte shell. */
html[data-claude-studio] ms-navbar-v2 ms-navbar-promo-card .promo-card-wrapper {
  background: var(--cs-surface) !important;
  border: 1px solid var(--cs-border-soft) !important;
  box-shadow: none !important;
  animation: none !important;
  padding: 0 !important;
}
html[data-claude-studio] ms-navbar-v2 ms-navbar-promo-card .promo-card-wrapper::before,
html[data-claude-studio] ms-navbar-v2 ms-navbar-promo-card .promo-card-wrapper::after {
  display: none !important;
  background: none !important;
  box-shadow: none !important;
  animation: none !important;
}
html[data-claude-studio] ms-navbar-v2 ms-navbar-promo-card a.promo-card {
  background: transparent !important;
  border: 0 !important;
  box-shadow: none !important;
}
html[data-claude-studio] ms-navbar-v2 ms-navbar-promo-card .title { color: var(--cs-text) !important; }
html[data-claude-studio] ms-navbar-v2 ms-navbar-promo-card :is(.subtitle, .subtitle-text) { color: var(--cs-muted) !important; }
html[data-claude-studio] ms-navbar-v2 .icon-button-row .icon-box {
  background: transparent !important;
  border-color: var(--cs-border-soft) !important;
  box-shadow: none !important;
}

/* Native theme classes may keep the white wordmark asset in warm-paper mode.
   Recolor only this existing logo mask/image; keep its brand, size and URL. */
html[data-claude-studio] ms-navbar-v2 .logo-wrapper > span.ms-custom-icon.notranslate {
  filter: brightness(0);
  opacity: .9;
}
html[data-claude-studio][data-cs-theme="dark"] ms-navbar-v2 .logo-wrapper > span.ms-custom-icon.notranslate {
  filter: brightness(0) invert(1);
}

/* Feather the actual header over the scroll boundary; older layouts without
   ms-header use the toolbar instead, never a second overlapping gradient. */
html[data-claude-studio] :is(.toolbar-left, .toolbar-right, ms-chat-bottom-overlay) {
  background: transparent !important;
  border-color: transparent !important;
  box-shadow: none !important;
}
html[data-claude-studio] ms-playground-toolbar {
  position: relative;
  z-index: 3;
  background: var(--cs-bg) !important;
  border-color: transparent !important;
  box-shadow: none !important;
}
html[data-claude-studio] ms-header {
  position: relative;
  z-index: 3;
  background: var(--cs-bg) !important;
  border-color: transparent !important;
  box-shadow: none !important;
  overflow: visible !important;
}
html[data-claude-studio] ms-header::before,
html[data-claude-studio] ms-playground-toolbar::before,
html[data-claude-studio] ms-playground-toolbar:has(ms-header)::after {
  display: none !important;
  background: none !important;
  box-shadow: none !important;
}
html[data-claude-studio] ms-header::after,
html[data-claude-studio] ms-playground-toolbar:not(:has(ms-header))::after {
  content: "" !important;
  display: block !important;
  position: absolute !important;
  inset: 100% 0 auto !important;
  height: 28px !important;
  transform: none !important;
  z-index: 1;
  background: linear-gradient(to bottom, var(--cs-bg) 0%, color-mix(in srgb, var(--cs-bg) 78%, transparent) 46%, transparent 100%) !important;
  box-shadow: none !important;
  pointer-events: none !important;
}
html[data-claude-studio] :is(ms-header, ms-playground-toolbar) :is(.page-title, .mode-title) {
  color: var(--cs-text) !important;
  font: 500 14.5px/1.4 var(--cs-ui) !important;
}
html[data-claude-studio] :is(ms-header, ms-playground-toolbar) .token-container {
  color: var(--cs-muted) !important;
  font: 400 12px/1.4 var(--cs-ui) !important;
  font-variant-numeric: tabular-nums;
}
html[data-claude-studio] :is(.ms-button-icon, .ms-button-borderless) {
  border-radius: 9px !important;
  color: var(--cs-muted) !important;
}
html[data-claude-studio] :is(.ms-button-icon, .ms-button-borderless):not([aria-disabled="true"]):hover {
  background: var(--cs-soft) !important;
  color: var(--cs-text) !important;
}

/* Header navigation toggles are native primary icons, not primary actions. */
html[data-claude-studio] :is(ms-header, ms-playground-toolbar) .ms-button-icon.ms-button-primary {
  background: transparent !important;
  border-color: transparent !important;
  box-shadow: none !important;
}
html[data-claude-studio] :is(ms-header, ms-playground-toolbar) .ms-button-icon.ms-button-primary:not(:disabled):not([aria-disabled="true"]):hover {
  background: var(--cs-soft) !important;
  color: var(--cs-text) !important;
}

/* 输入框基础 */
html[data-claude-studio] ms-prompt-box { display: block; background: transparent !important; border: 0 !important; box-shadow: none !important; overflow: visible; }
html[data-claude-studio] ms-prompt-box .prompt-box-container { margin: 0 !important; padding: 15px 14px 11px !important; background: var(--cs-input-bg) !important; border: 1px solid var(--cs-border) !important; border-radius: 20px !important; box-shadow: var(--cs-shadow) !important; }
html[data-claude-studio] ms-prompt-box:focus-within .prompt-box-container { border-color: var(--cs-border-focus) !important; box-shadow: var(--cs-shadow-hover) !important; }
/* Focus deepens the card edge without drawing a second heavy ring. */
@media (forced-colors: none) {
  html[data-claude-studio] ms-prompt-box .prompt-box-container:has(textarea:focus) {
    border-color: var(--cs-border-focus) !important;
    box-shadow: var(--cs-shadow-hover) !important;
  }
  html[data-claude-studio] ms-prompt-box .prompt-box-container textarea:focus-visible {
    outline: none !important;
  }
}
html[data-claude-studio] ms-prompt-box textarea { background: transparent !important; color: var(--cs-text) !important; font: 16px/1.5 var(--cs-ui) !important; caret-color: var(--cs-accent); field-sizing: content; height: auto !important; min-height: 66px !important; max-height: 30vh !important; padding: 0 !important; box-sizing: border-box; }
html[data-claude-studio] ms-prompt-box textarea::placeholder { color: var(--cs-placeholder) !important; opacity: 1; }
html[data-claude-studio] ms-prompt-box button { font-size: 12px !important; }
html[data-claude-studio] ms-prompt-box .buttons-row { gap: 6px !important; align-items: center !important; flex-wrap: wrap; row-gap: 10px !important; }
html[data-claude-studio] ms-prompt-box .button-row-left { gap: 5px !important; min-width: 0; }
html[data-claude-studio] ms-prompt-box .button-wrapper { display: flex; gap: 7px !important; align-items: center; margin-left: auto; }
html[data-claude-studio] ms-prompt-box :is(ms-add-media-button, ms-paid-api-key-button, ms-stt-button) button { min-width: 30px !important; width: 30px !important; height: 30px !important; padding: 3px !important; border: 0 !important; box-shadow: none !important; background: transparent !important; color: var(--cs-muted) !important; border-radius: 7px !important; }
html[data-claude-studio] ms-prompt-box ms-prompt-box-tools button { height: 30px !important; padding: 3px 7px !important; border: 0 !important; box-shadow: none !important; background: transparent !important; color: var(--cs-muted) !important; font-size: 12px !important; }
html[data-claude-studio] ms-prompt-box .enabled-tool-container { background: var(--cs-soft) !important; border-radius: 7px !important; max-width: 180px; }
html[data-claude-studio] ms-prompt-box .enabled-tool { background: transparent !important; color: var(--cs-muted) !important; }
html[data-claude-studio] ms-prompt-box .tool-name { display: block; max-width: 125px; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font-size: 11px !important; }

/* The native Run button keeps its label, disabled state and Stop lifecycle. */
html[data-claude-studio] ms-prompt-box ms-run-button button[data-cs-send] {
  position: relative !important;
  width: 32px !important;
  min-width: 32px !important;
  height: 32px !important;
  padding: 0 !important;
  border-radius: 9px !important;
  font-size: 0 !important;
  background: var(--cs-brand) !important;
  border-color: var(--cs-brand) !important;
  box-shadow: none !important;
}
html[data-claude-studio] ms-prompt-box ms-run-button button[data-cs-send]:not(:disabled):not([aria-disabled="true"]):hover {
  background: #C6613F !important;
  border-color: #C6613F !important;
}
html[data-claude-studio] ms-prompt-box ms-run-button button[data-cs-send] > * { opacity: 0 !important; }
html[data-claude-studio] ms-prompt-box ms-run-button button[data-cs-send]::after {
  content: "" !important;
  position: absolute;
  inset: 6px;
  background: #FFFFFF;
  -webkit-mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M12 19V5m-6 6 6-6 6 6' fill='none' stroke='black' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") center / contain no-repeat;
  mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M12 19V5m-6 6 6-6 6 6' fill='none' stroke='black' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") center / contain no-repeat;
  pointer-events: none;
}
html[data-claude-studio] ms-prompt-box ms-run-button button[data-cs-send]:is(:disabled, [aria-disabled="true"]) { opacity: .45 !important; }

/* Native settings controls: surface-only rules leave layout and exit motion alone. */
html[data-claude-studio] ms-right-side-panel {
  background: var(--cs-sidebar-bg) !important;
  border-left: 1px solid var(--cs-border-soft) !important;
}
html[data-claude-studio] ms-run-settings,
html[data-claude-studio] ms-run-settings :is(.overlay-header, .settings-items-wrapper) {
  background: var(--cs-sidebar-bg) !important;
  color: var(--cs-text) !important;
}
html[data-claude-studio] ms-run-settings {
  --mat-sys-primary: var(--cs-accent);
  --mat-sys-secondary: var(--cs-accent);
  --mat-sys-tertiary: var(--cs-accent);
  --mdc-switch-selected-track-color: var(--cs-brand);
  --mdc-switch-selected-hover-track-color: var(--cs-brand);
  --mdc-switch-selected-focus-track-color: var(--cs-brand);
  --mdc-switch-selected-pressed-track-color: var(--cs-brand);
  --mdc-switch-selected-handle-color: #FFFFFF;
  --mdc-slider-handle-color: var(--cs-brand);
  --mdc-slider-active-track-color: var(--cs-brand);
}
html[data-claude-studio] ms-run-settings :is(.mat-mdc-slide-toggle, .mat-mdc-slider) {
  --mdc-switch-selected-track-color: var(--cs-brand) !important;
  --mdc-switch-selected-hover-track-color: var(--cs-brand) !important;
  --mdc-switch-selected-focus-track-color: var(--cs-brand) !important;
  --mdc-switch-selected-pressed-track-color: var(--cs-brand) !important;
  --mdc-switch-selected-handle-color: #FFFFFF !important;
  --mdc-switch-selected-hover-handle-color: #FFFFFF !important;
  --mdc-switch-selected-focus-handle-color: #FFFFFF !important;
  --mdc-switch-selected-pressed-handle-color: #FFFFFF !important;
  --mdc-slider-handle-color: var(--cs-brand) !important;
  --mdc-slider-active-track-color: var(--cs-brand) !important;
  --mat-switch-selected-focus-state-layer-color: var(--cs-brand) !important;
  --mat-switch-selected-hover-state-layer-color: var(--cs-brand) !important;
}
html[data-claude-studio] ms-run-settings :is(mat-select, button:not(.mdc-switch, .ms-button-icon, .ms-button-borderless)) {
  border-color: var(--cs-border) !important;
  background-color: var(--cs-input-bg) !important;
  color: var(--cs-text) !important;
  border-radius: 10px !important;
}
html[data-claude-studio] ms-run-settings :is(h2, h3) { color: var(--cs-text) !important; font-family: var(--cs-ui) !important; }
html[data-claude-studio] :is(.mat-mdc-menu-panel, .mat-mdc-select-panel, mat-dialog-container .mdc-dialog__surface) {
  background: var(--cs-surface) !important;
  color: var(--cs-text) !important;
  border: 1px solid var(--cs-border) !important;
  border-radius: 14px !important;
  box-shadow: var(--cs-shadow-hover) !important;
}
html[data-claude-studio] :is(.mat-mdc-option, .mat-mdc-menu-item) { color: var(--cs-text) !important; font-family: var(--cs-ui) !important; }
html[data-claude-studio] :is(.mat-mdc-option.mdc-list-item--selected, .mat-mdc-option:hover, .mat-mdc-menu-item:hover) { background: var(--cs-soft) !important; }
html[data-claude-studio] .mat-mdc-option.mdc-list-item--selected .mdc-list-item__primary-text { color: var(--cs-accent-text) !important; }

/* 对话正文排版 (滚动容器铺满全宽以便滚动条贴最右侧且左右留白原生可滚，正文内容内部居中并支持自由调宽) */
html[data-claude-studio] .chat-view-container:not(.zero-state) {
  max-width: none !important;
  width: 100% !important;
  margin-inline: 0 !important;
  padding-inline: 0 !important;
  box-sizing: border-box !important;
}
html[data-claude-studio] .chat-view-container:not(.zero-state) ms-autoscroll-container {
  width: 100% !important;
  max-width: none !important;
  box-sizing: border-box !important;
  padding-inline: 20px !important;
}
html[data-claude-studio] .chat-view-container:not(.zero-state) .chat-session-content {
  --ms-chat-session-content-max-width: var(--cs-chat-width, 960px);
  max-width: var(--cs-chat-width, 960px) !important;
  width: 100% !important;
  margin-inline: auto !important;
  box-sizing: border-box !important;
  padding-inline: 16px !important;
}
/* 将 AI Studio 自带的右侧滑动条/对话定位轨贴靠到主对话区最右侧边缘 */
html[data-claude-studio] .chat-view-container:not(.zero-state) ms-chat-session > ms-items-scrollbar {
  right: 0 !important;
}
/* Keep horizontal scrolling inside wide content, not on the conversation column. */
html[data-claude-studio] .chat-view-container:not(.zero-state, .side-by-side),
html[data-claude-studio] .chat-view-container:not(.zero-state, .side-by-side) ms-autoscroll-container {
  overflow-x: hidden !important;
}
html[data-claude-studio] .chat-view-container:not(.zero-state, .side-by-side) ms-autoscroll-container {
  overflow-y: auto !important;
}
html[data-claude-studio] .chat-view-container:not(.zero-state, .side-by-side) :is(ms-code-block pre, ms-cmark-node .table-container) {
  box-sizing: border-box;
  max-width: 100%;
  overflow-x: auto;
}
/* 对话态底栏容器保持全宽以支持两侧留白滚轮转发，输入框本身按 --cs-chat-width 居中 */
html[data-claude-studio]:not([data-cs-home]) .chunk-editor-main > footer {
  max-width: none !important;
  width: 100% !important;
  margin-inline: 0 !important;
  align-items: center !important;
  box-sizing: border-box !important;
  padding-bottom: calc(6px + env(safe-area-inset-bottom, 0px)) !important;
}
html[data-claude-studio]:not([data-cs-home]) .chunk-editor-main > footer > ms-prompt-box {
  max-width: var(--cs-chat-width, 960px) !important;
  width: calc(100% - 48px) !important;
  margin-inline: auto !important;
  box-sizing: border-box !important;
}
/* AI Studio sets Inter on .markdown-wrapper. Set every reading host explicitly,
   not every descendant: icons, code and KaTeX keep their own font contracts. */
html[data-claude-studio] :is(ms-text-chunk, .markdown) { color: var(--cs-text) !important; font: 16px/1.7 var(--cs-reading) !important; }
html[data-claude-studio] .chat-turn-container.model .model-prompt-container :is(ms-conversation-markdown, ms-text-chunk, .markdown, .markdown-wrapper):not(.thought-detail-text):not(.thought-detail-text *) {
  color: var(--cs-text) !important;
  font: 400 16px/1.7 var(--cs-reading) !important;
  letter-spacing: normal !important;
}
html[data-claude-studio] ms-cmark-node { color: inherit !important; font-family: inherit !important; font-size: inherit !important; line-height: inherit !important; }
html[data-claude-studio] :is(ms-cmark-node, .markdown) :is(p, ul, ol, li, blockquote, th, td) { font-family: inherit !important; font-size: inherit !important; line-height: inherit !important; }
html[data-claude-studio] :is(ms-cmark-node, .markdown) :is(h1, h2, h3, h4) { font-family: var(--cs-reading) !important; color: var(--cs-text) !important; font-weight: 600; line-height: 1.4 !important; letter-spacing: -.02em; margin: 1.4em 0 .55em !important; }
html[data-claude-studio] :is(ms-cmark-node, .markdown) h1 { font-size: 1.5em !important; }
html[data-claude-studio] :is(ms-cmark-node, .markdown) h2 { font-size: 1.25em !important; }
html[data-claude-studio] :is(ms-cmark-node, .markdown) h3 { font-size: 1.125em !important; }
html[data-claude-studio] :is(ms-cmark-node, .markdown) p { margin: 0 0 14px !important; }
html[data-claude-studio] :is(ms-cmark-node, .markdown) :is(ul, ol) { margin: 8px 0 14px !important; padding-left: 26px; }
html[data-claude-studio] :is(ms-cmark-node, .markdown) li { margin: 6px 0 !important; }
html[data-claude-studio] :is(ms-cmark-node, .markdown) li::marker { color: var(--cs-muted); }
html[data-claude-studio] :is(ms-cmark-node, .markdown) hr { border: 0; border-top: 1px solid var(--cs-border-soft); margin: 26px 0; }
html[data-claude-studio] :is(ms-cmark-node, .markdown) a { color: var(--cs-accent-text) !important; text-decoration: underline; text-underline-offset: 3px; }
html[data-claude-studio] :is(ms-cmark-node, .markdown) :not(pre) > code { color: var(--cs-code) !important; background: var(--cs-code-bg) !important; border-radius: 4px; padding: 2px 5px; font-family: "SFMono-Regular", Consolas, monospace !important; }
html[data-claude-studio] :is(ms-cmark-node, .markdown) pre { background: var(--cs-code-bg) !important; border: 1px solid var(--cs-border) !important; border-radius: 12px; padding: 16px; font-family: "SFMono-Regular", Consolas, monospace !important; }
html[data-claude-studio] ms-code-block {
  display: block;
  max-width: 100%;
  min-width: 0;
  margin: 18px 0;
  background: var(--cs-code-bg) !important;
  border: 1px solid var(--cs-border) !important;
  border-radius: 12px;
}
html[data-claude-studio] ms-code-block :is(mat-expansion-panel, .mat-expansion-panel) {
  background: transparent !important;
  color: var(--cs-text) !important;
  box-shadow: none !important;
  border-radius: inherit;
}
html[data-claude-studio] ms-code-block :is(.code-block-header, mat-expansion-panel-header) {
  background: var(--cs-surface) !important;
  color: var(--cs-muted) !important;
  border-bottom: 1px solid var(--cs-border-soft);
  border-radius: 11px 11px 0 0;
  font: 500 12px/1.5 var(--cs-ui) !important;
}
html[data-claude-studio] ms-code-block .mat-expansion-panel-header-title { color: inherit !important; font: inherit !important; }
html[data-claude-studio] :is(ms-cmark-node, .markdown) ms-code-block pre,
html[data-claude-studio] ms-code-block pre {
  margin: 0 !important;
  border: 0 !important;
  border-radius: 0 0 11px 11px;
  color: var(--cs-text);
  font: 13px/1.65 "SFMono-Regular", Consolas, monospace !important;
}
html[data-claude-studio] ms-code-block pre code {
  font: inherit !important;
  background: transparent !important;
  padding: 0;
}
html[data-claude-studio] :is(ms-cmark-node, .markdown) .table-container {
  max-width: 100%;
  overflow-x: auto;
  border: 1px solid var(--cs-border);
  border-radius: 10px;
  margin: 18px 0;
}
html[data-claude-studio] :is(ms-cmark-node, .markdown) table { border-collapse: separate; border-spacing: 0; width: 100%; font-size: 14px !important; line-height: 1.5 !important; border: 1px solid var(--cs-border); border-radius: 10px; }
html[data-claude-studio] :is(ms-cmark-node, .markdown) .table-container table { border: 0; border-radius: 0; }
html[data-claude-studio] :is(ms-cmark-node, .markdown) :is(th, td) { border: 0 !important; border-bottom: 1px solid var(--cs-border-soft) !important; padding: 10px 13px; text-align: left; }
html[data-claude-studio] :is(ms-cmark-node, .markdown) tr:last-child td { border-bottom: 0 !important; }
html[data-claude-studio] :is(ms-cmark-node, .markdown) th { background: var(--cs-sidebar-bg) !important; font-weight: 600; }
html[data-claude-studio] :is(ms-cmark-node, .markdown) blockquote { border: 0; border-left: 2.5px solid var(--cs-border-focus); background: transparent; border-radius: 0; color: var(--cs-text); padding: 0 18px; margin: 18px 0; font-style: normal; }
html[data-claude-studio] ms-hallucinations-disclaimer.chat-hallucinations-disclaimer {
  color: var(--cs-muted) !important;
  font: 400 11.5px/1.5 var(--cs-ui) !important;
  margin-block: 16px 10px;
}
html[data-claude-studio] ms-hallucinations-disclaimer .disclaimer-text { font: inherit !important; color: inherit !important; }

/* ==================== 100% 还原图一：Claude 居中极简首页 (Zero-State) ==================== */
/* 彻底隐藏谷歌原生的 RECENT 列表、Build with Gemini 4 Argon 推广横幅与 3D 卡片 */
html[data-claude-studio][data-cs-home] .chat-view-container.zero-state,
html[data-claude-studio][data-cs-home] ms-zero-state,
html[data-claude-studio][data-cs-home] .zero-state-container,
html[data-claude-studio][data-cs-home] .empty-state[data-kind="chat"] {
  display: none !important;
}

/* 垂直居中容器 */
html[data-claude-studio][data-cs-home] .chunk-editor-main {
  position: relative !important;
  justify-content: center !important;
  padding-bottom: 12vh !important;
}
html[data-claude-studio][data-cs-home] ms-playground-toolbar {
  position: absolute !important;
  inset: 0 0 auto 0 !important;
  z-index: 2 !important;
}
html[data-claude-studio][data-cs-home] .chat-container {
  flex: 0 0 auto !important;
  width: 100% !important;
  max-width: var(--cs-chat-width, 960px) !important;
  margin: 0 auto !important;
  padding: 0 24px !important;
  box-sizing: border-box !important;
}
html[data-claude-studio][data-cs-home] .chunk-editor-main > footer {
  flex: 0 0 auto !important;
  position: relative !important;
  bottom: auto !important;
  width: calc(100% - 48px) !important;
  max-width: 740px !important;
  margin: 0 auto !important;
  padding: 0 !important;
}
html[data-claude-studio][data-cs-home] .chunk-editor-main > footer::before { display: none !important; }
html[data-claude-studio][data-cs-home] ms-chat-bottom-overlay { background: transparent !important; }

/* Welcome title and hand-drawn organic starburst */
#claude-studio-welcome { display: none; }
html[data-claude-studio][data-cs-home] #claude-studio-welcome {
  display: flex !important;
  width: 100% !important;
  align-items: center !important;
  justify-content: center !important;
  gap: 13px !important;
  padding: 0 0 32px !important;
}
#claude-studio-welcome .cs-sun {
  color: var(--cs-brand) !important;
  display: inline-flex !important;
  flex: 0 0 auto;
  width: 42px;
  height: 42px;
}
#claude-studio-welcome .cs-sun svg { display: block; width: 100%; height: 100%; fill: currentColor; }
#claude-studio-welcome h2 {
  margin: 0 !important;
  font: 400 34px/1.5 var(--cs-reading-serif) !important;
  letter-spacing: -0.035em !important;
  color: var(--cs-welcome-heading) !important;
}

/* 输入框内模型选择器 pill */
#claude-studio-model { display: none; }
html[data-claude-studio] #claude-studio-model {
  display: inline-flex !important;
  align-items: center !important;
  gap: 7px !important;
  border: 0 !important;
  background: transparent !important;
  color: var(--cs-muted) !important;
  padding: 6px 7px !important;
  border-radius: 7px !important;
  white-space: nowrap !important;
  font: 12px/1.4 var(--cs-ui) !important;
  cursor: pointer !important;
  max-width: 175px !important;
  overflow: hidden !important;
  text-overflow: ellipsis !important;
}
html[data-claude-studio] #claude-studio-model:hover {
  background: var(--cs-soft) !important;
  color: var(--cs-text) !important;
}
html[data-claude-studio] #claude-studio-model::after {
  content: '' !important;
  width: 5px;
  height: 5px;
  flex: 0 0 5px;
  border-right: 1.5px solid currentColor;
  border-bottom: 1.5px solid currentColor;
  transform: rotate(45deg) translate(-1px, -1px);
}

/* 4 个快捷灵感胶囊 */
#claude-studio-starters { display: none; }
html[data-claude-studio][data-cs-home] #claude-studio-starters {
  display: flex !important;
  width: 100%;
  box-sizing: border-box;
  align-self: center;
  justify-content: center !important;
  flex-wrap: wrap !important;
  gap: 8px !important;
  margin-top: 18px !important;
}
html[data-claude-studio] #claude-studio-starters button {
  display: flex !important;
  align-items: center !important;
  gap: 6px !important;
  padding: 8px 12px !important;
  border: 1px solid var(--cs-starter-border) !important;
  border-radius: 999px !important;
  background: transparent !important;
  color: var(--cs-muted) !important;
  font: 12px/1.4 var(--cs-ui) !important;
  cursor: pointer !important;
  transition: background-color .15s ease, color .15s ease !important;
}
html[data-claude-studio] #claude-studio-starters button:hover {
  background: var(--cs-soft) !important;
  color: var(--cs-text) !important;
}
html[data-claude-studio] #claude-studio-starters svg {
  width: 17px;
  height: 17px;
  stroke: currentColor;
}
html[data-claude-studio][data-cs-draft] #claude-studio-starters {
  visibility: hidden !important;
  pointer-events: none !important;
}

/* One native composer surface; narrow conversation composers keep two short rows. */
html[data-claude-studio] ms-prompt-box .prompt-box-container {
  display: flex !important;
  flex-direction: column !important;
  gap: 10px;
  min-width: 0;
}
html[data-claude-studio] ms-prompt-box .textarea-row { width: 100%; min-width: 0; margin: 0 !important; }
html[data-claude-studio] ms-prompt-box .text-wrapper { min-width: 0; min-height: 0 !important; }
html[data-claude-studio] ms-prompt-box textarea { width: 100% !important; padding: 0 !important; }
html[data-claude-studio]:not([data-cs-home]) ms-prompt-box {
  container: cs-conversation-composer / inline-size;
}
html[data-claude-studio]:not([data-cs-home]) ms-prompt-box textarea { min-height: 24px !important; }
html[data-claude-studio]:not([data-cs-home]) ms-prompt-box .prompt-box-container {
  padding: 6px 12px !important;
  gap: 2px;
}
html[data-claude-studio] ms-prompt-box .buttons-row {
  display: flex !important;
  justify-content: space-between;
  width: 100%;
  min-width: 0;
  margin: 0 !important;
}
html[data-claude-studio] ms-prompt-box .button-row-left {
  position: static;
  display: flex;
  align-items: center;
  flex: 0 1 auto;
  flex-wrap: wrap;
  height: auto;
  margin: 0 !important;
}
html[data-claude-studio] ms-prompt-box .button-wrapper { flex: 0 1 auto; min-width: 0; }
html[data-claude-studio] ms-prompt-box ms-add-media-button,
html[data-claude-studio] #claude-studio-model { position: static; }
html[data-claude-studio] #claude-studio-model { min-width: 0; }
html[data-claude-studio][data-cs-home] ms-prompt-box .prompt-box-container { border-radius: 23px !important; }
/* Fit the native rows side by side when the composer itself has enough room.
   Full-width native extras (e.g. separate attachment rows) keep the column layout. */
@container cs-conversation-composer (min-width: 620px) {
  html[data-claude-studio] ms-prompt-box .prompt-box-container:has(> .textarea-row:first-child + .buttons-row:last-child) {
    display: grid !important;
    grid-template-columns: minmax(0, 1fr) fit-content(58%);
    gap: 4px 12px;
    align-items: end;
  }
  html[data-claude-studio] ms-prompt-box .prompt-box-container > .textarea-row { align-self: center; }
}
html[data-claude-studio]:not([data-cs-home]) ms-chat-bottom-overlay { height: 8px !important; }
html[data-claude-studio]:not([data-cs-home]) .chunk-editor-main > footer > ms-chat-bottom-overlay .bottom-overlay {
  background: linear-gradient(to top, var(--cs-bg), transparent) !important;
}

/* Slim visible scrollbars, with the native positioning rail and hit area intact. */
html[data-claude-studio] :is(ms-autoscroll-container, ms-code-block pre, .table-container, .katex-display) {
  scrollbar-width: thin;
  scrollbar-color: var(--cs-border-focus) transparent;
}
html[data-claude-studio] :is(ms-autoscroll-container, ms-code-block pre, .table-container, .katex-display)::-webkit-scrollbar { width: 7px; height: 7px; }
html[data-claude-studio] :is(ms-autoscroll-container, ms-code-block pre, .table-container, .katex-display)::-webkit-scrollbar-track { background: transparent; }
html[data-claude-studio] :is(ms-autoscroll-container, ms-code-block pre, .table-container, .katex-display)::-webkit-scrollbar-thumb { background: var(--cs-border-focus); border: 2px solid var(--cs-bg); border-radius: 8px; }
html[data-claude-studio] ms-items-scrollbar .scrollbar-line { background-color: var(--cs-border-soft) !important; }
html[data-claude-studio] ms-items-scrollbar .scrollbar-handle { background-color: var(--cs-border-focus) !important; border-radius: 8px; }
html[data-claude-studio] ms-items-scrollbar .items-scrollbar-item button { color: var(--cs-muted) !important; }
/* This is the model-message toolbar, not the settings panel's .actions.
   Native opacity, edit visibility and focus-within behavior remain untouched. */
html[data-claude-studio] .chat-turn-container.model .actions.hover-or-edit {
  background: var(--cs-surface) !important;
  border: 1px solid var(--cs-border-soft) !important;
  border-radius: 10px;
  color: var(--cs-muted);
}
html[data-claude-studio] .chat-turn-container.model .actions.hover-or-edit button {
  color: var(--cs-muted) !important;
}
html[data-claude-studio] .chat-turn-container.model .actions.hover-or-edit button:not(:disabled):not([aria-disabled="true"]):hover {
  background: var(--cs-soft) !important;
  color: var(--cs-text) !important;
}
html[data-claude-studio] .chat-turn-container .actions.hover-or-edit button { border-radius: 7px !important; }
html[data-claude-studio] .chat-turn-container .actions.hover-or-edit button:focus-visible { opacity: 1; }

/* 行内与块级公式 */
html[data-claude-studio] pre:has(.katex) { background: transparent !important; border: 0 !important; box-shadow: none !important; padding: 4px 0 !important; }
html[data-claude-studio] .katex-display { overflow-x: auto; overflow-y: hidden; max-width: 100%; margin: .75em 0 !important; }
html[data-claude-studio] ms-cmark-node:has(>ms-katex.inline) { display: contents !important; }
html[data-claude-studio] :is(ms-katex.inline, ms-katex.inline pre, ms-katex.inline code.rendered, ms-katex.inline .katex, ms-katex.inline .katex-display) { display: inline !important; width: auto !important; max-width: none !important; margin: 0 !important; padding: 0 !important; overflow: visible !important; text-align: inherit !important; vertical-align: baseline !important; }
html[data-claude-studio] :is(ms-katex.inline, ms-katex.inline pre, ms-katex.inline code.rendered) { white-space: normal !important; }
html[data-claude-studio] ms-katex.inline .katex { white-space: nowrap !important; }

/* 气泡式对话 */
/* Keep the user's original turn in the flow; native pinning also adds a fade
   and compensates scroll targets for the height of the pinned turn. */
html[data-claude-studio] .chat-turn-exchange > ms-chat-turn.user-turn.is-pinned:not(.agent-environment-host) {
  position: relative !important;
  top: auto !important;
  z-index: auto !important;
  background-color: transparent !important;
}
html[data-claude-studio] .chat-turn-exchange > ms-chat-turn.user-turn.is-pinned:not(.agent-environment-host)::after {
  content: none !important;
}
html[data-claude-studio] .chat-turn-exchange:has(> ms-chat-turn.user-turn.is-pinned:not(.agent-environment-host)) > ms-chat-turn.has-pinned-prompt {
  --ms-autoscroll-container-padding-top: inherit !important;
  --pinned-actions-offset: 0px !important;
}
html[data-claude-studio] .chat-turn-container.user { background: transparent !important; border: 0 !important; box-shadow: none !important; padding: 0 !important; margin: 16px 0 28px !important; }
html[data-claude-studio] .user-prompt-container:not(.virtual-scroll-container) { background: var(--cs-user-bg) !important; border: 0 !important; border-radius: 16px !important; padding: 14px 18px !important; margin-left: auto !important; max-width: 82% !important; width: fit-content !important; }
html[data-claude-studio] .user-prompt-container :is(ms-text-chunk, .markdown) { font: 14px/1.6 var(--cs-ui) !important; }
/* Rendered user messages: leave the composer and the inline editor unchanged. */
html[data-claude-studio] .chat-turn-container.user.render {
  padding-inline: 8px !important;
  margin-bottom: 32px !important;
}
html[data-claude-studio] .chat-turn-container.user.render > .user-prompt-container:not(.virtual-scroll-container) {
  box-sizing: border-box;
  border: 1px solid var(--cs-border-soft) !important;
  border-radius: 17px !important;
  padding: 11px 17px !important;
}
/* AI Studio's virtual grid is a full-width measurement layer, not a bubble.
   fit-content here collapses its minmax(0, 1fr) track to zero. Keep the grid
   and its height placeholder intact; theme only the native text chunk. */
html[data-claude-studio] .chat-turn-container.user.render > .user-prompt-container.virtual-scroll-container {
  width: 100% !important;
  max-width: none !important;
  padding: 0 !important;
  margin-inline: 0 !important;
  background: transparent !important;
  border: 0 !important;
  border-radius: 0 !important;
  box-shadow: none !important;
}
html[data-claude-studio] .chat-turn-container.user.render > .user-prompt-container.virtual-scroll-container > .turn-content > ms-prompt-chunk.text-chunk {
  box-sizing: border-box;
  max-width: 82% !important;
  background: var(--cs-user-bg) !important;
  border: 1px solid var(--cs-border-soft) !important;
  border-radius: 17px !important;
  padding: 11px 17px !important;
}
html[data-claude-studio] .chat-turn-container.user.render .user-prompt-container :is(ms-text-chunk, ms-conversation-markdown, .markdown, .markdown-wrapper) {
  font: 16px/1.5 var(--cs-ui) !important;
  text-align: start;
}
/* The answer's paragraph rhythm must not add bottom padding inside a user bubble. */
html[data-claude-studio] .chat-turn-container.user.render .user-prompt-container
  :is(.markdown, ms-cmark-node.user-chunk, ms-cmark-node.user-chunk > ms-cmark-node:last-child) > p:last-child {
  margin-block-end: 0 !important;
}
html[data-claude-studio] .chat-turn-container.user.render > .user-prompt-container > .turn-content > .turn-separator {
  display: none !important;
}
/* Keep the native author heading and time in the accessibility tree, without a visual row. */
html[data-claude-studio] .chat-turn-container.user.render > .user-prompt-container > .turn-content > .author-label {
  position: absolute;
  inline-size: 1px;
  block-size: 1px;
  margin: 0 !important;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
html[data-claude-studio] .chat-turn-container.model {
  background: transparent !important;
  border: 0 !important;
  box-shadow: none !important;
  padding: 0 8px !important;
  margin: 0 0 32px !important;
  position: relative !important;
}
html[data-claude-studio] .model-prompt-container {
  padding: 0 !important;
}

/* Thoughts: use a quiet disclosure above the answer, with AI Studio's native toggle. */
html[data-claude-studio] ms-chat-turn.thought-activity-host > .chat-turn-container.model {
  margin-bottom: 0 !important;
}
html[data-claude-studio] ms-thought-chunk {
  margin-bottom: 0 !important;
}
html[data-claude-studio] ms-thought-chunk .compact-accordion > .thought-panel {
  background: transparent !important;
  border: 0 !important;
  border-radius: 0 !important;
  box-shadow: none !important;
}
html[data-claude-studio] ms-thought-chunk .thought-panel > .top-panel-header {
  display: inline-flex !important;
  align-items: center;
  gap: 10px;
  box-sizing: border-box;
  max-width: 100%;
  min-height: 32px;
  height: auto !important;
  padding: 4px 8px !important;
  border-radius: 7px !important;
  background: transparent !important;
  color: var(--cs-muted) !important;
  font: 500 13px/1.4 var(--cs-ui) !important;
}
html[data-claude-studio] ms-thought-chunk .thought-panel > .top-panel-header[aria-disabled="false"]:hover {
  background: var(--cs-soft) !important;
  color: var(--cs-text) !important;
}
html[data-claude-studio] ms-thought-chunk .thought-panel > .top-panel-header:focus-visible {
  outline: 2px solid var(--cs-accent) !important;
  outline-offset: -2px;
}
html[data-claude-studio] ms-thought-chunk .top-panel-header .top-panel-title {
  gap: 6px;
  margin: 0 !important;
  color: inherit !important;
  font: inherit !important;
  filter: grayscale(1);
}
html[data-claude-studio] ms-thought-chunk .thought-panel > .top-panel-header[aria-disabled="false"]::after {
  content: "";
  flex: 0 0 6px;
  height: 6px;
  border: solid currentColor;
  border-width: 0 1.5px 1.5px 0;
  transform: rotate(-45deg);
}
html[data-claude-studio] ms-thought-chunk .thought-panel > .top-panel-header[aria-expanded="true"]::after {
  transform: translateY(-2px) rotate(45deg);
}
html[data-claude-studio] ms-thought-chunk .thought-panel > .mat-expansion-panel-content-wrapper .mat-expansion-panel-body {
  margin: 4px 0 8px 8px;
  padding: 2px 0 2px 14px !important;
  border-inline-start: 1px solid var(--cs-border);
}
html[data-claude-studio] ms-thought-chunk .thought-panel .mat-expansion-panel-body :is(ms-text-chunk, .markdown) {
  color: var(--cs-muted) !important;
  font-size: 15px !important;
}
/* Hide the secondary hint only when the native header is available as the disclosure. */
html[data-claude-studio] ms-thought-chunk .compact-accordion:has(> .thought-panel > .top-panel-header[aria-disabled="false"])
  > mat-expansion-panel[disabled]:has(> mat-expansion-panel-header .thought-panel-footer) {
  display: none !important;
}

/* New AI Studio Thought trace: keep the native top-level disclosure and state.
   Scope to natural-trace so tool/agent activity outside Thought stays native. */
html[data-claude-studio] ms-agent-activity-steps:has(> .natural-trace) {
  display: block;
  min-width: 0;
  margin-bottom: 4px;
}
html[data-claude-studio] ms-agent-activity-steps .natural-trace .steps-header {
  min-height: 32px;
  max-width: 100% !important;
  margin: 0 0 0 -6px !important;
  padding: 4px 6px !important;
  gap: 6px !important;
  border-radius: 7px !important;
  color: var(--cs-muted) !important;
  font: 500 13px/1.5 var(--cs-ui) !important;
}
html[data-claude-studio] ms-agent-activity-steps .natural-trace .steps-header:enabled:hover,
html[data-claude-studio] ms-agent-activity-steps .natural-trace .tool-summary-row:enabled:hover {
  background: var(--cs-soft) !important;
}
html[data-claude-studio] ms-agent-activity-steps .natural-trace :is(.steps-header, .tool-summary-row):focus-visible {
  outline: 2px solid var(--cs-accent) !important;
  outline-offset: -2px !important;
}
html[data-claude-studio] ms-agent-activity-steps .natural-trace .header-title:not(.animate-shimmer) {
  color: inherit !important;
  font: inherit !important;
}
/* Hide only the completed/static sparkle; leave running and error indicators. */
html[data-claude-studio] ms-agent-activity-steps .natural-trace .status-icon-container:has(> .status-sparkles) {
  display: none !important;
}
html[data-claude-studio] ms-agent-activity-steps .natural-trace .steps-header > .step-expand-icon {
  color: inherit !important;
  opacity: .8 !important;
  font-size: 14px !important;
}
html[data-claude-studio] ms-agent-activity-steps .natural-trace .steps-list {
  width: calc(100% - 6px) !important;
  margin: 4px 0 12px 6px !important;
  padding: 2px 0 2px 16px !important;
  border-inline-start: 1px solid var(--cs-border) !important;
}
html[data-claude-studio] ms-agent-activity-steps .natural-trace .steps-list::before {
  display: none !important;
}
html[data-claude-studio] ms-agent-activity-steps .natural-trace .step-detail-container {
  margin: 4px 0 8px !important;
}
html[data-claude-studio] ms-agent-activity-steps .natural-trace .thought-detail-text {
  max-height: none !important;
  padding: 0 !important;
  border: 0 !important;
  border-radius: 0 !important;
  background: transparent !important;
  overflow: visible !important;
}
html[data-claude-studio] ms-agent-activity-steps .natural-trace .thought-detail-text,
html[data-claude-studio] ms-agent-activity-steps .natural-trace .thought-detail-text :is(ms-text-chunk, .markdown, .markdown-wrapper) {
  color: var(--cs-muted) !important;
  font: 400 14px/1.65 var(--cs-ui) !important;
}
html[data-claude-studio] ms-agent-activity-steps .natural-trace .thought-detail-text :is(h1, h2, h3, h4) {
  color: var(--cs-muted) !important;
  font: 600 14px/1.5 var(--cs-ui) !important;
  margin: .8em 0 .35em !important;
}
/* A single completed text-only thought needs one disclosure, not two. Do not
   flatten running/error steps, image-bearing traces, or multi-step tool work.
   Inherit visibility from the outer native disclosure so collapsed text stays
   hidden from both the screen and the accessibility tree. */
html[data-claude-studio] ms-agent-activity-steps .natural-trace
  .step-item:only-child:not(.is-error):has(> .step-content > .tool-summary-row > .step-status-completed)
  > .step-content:has(> .step-detail-wrapper .thought-detail-text):not(:has(.thought-detail-image-box))
  > .tool-summary-row {
  display: none !important;
}
html[data-claude-studio] ms-agent-activity-steps .natural-trace
  .step-item:only-child:not(.is-error):has(> .step-content > .tool-summary-row > .step-status-completed)
  > .step-content:has(> .step-detail-wrapper .thought-detail-text):not(:has(.thought-detail-image-box))
  > .step-detail-wrapper {
  grid-template-rows: 1fr !important;
  opacity: 1 !important;
  visibility: inherit !important;
}
/* Height interpolation made native virtual scrolling remeasure long thoughts
   every frame. Commit geometry once; the click controller animates pixels only. */
html[data-claude-studio] ms-agent-activity-steps .natural-trace > .collapsible-wrapper {
  transition: none !important;
}
html[data-claude-studio] ms-agent-activity-steps .natural-trace .step-item.ais-step-in {
  animation: none !important;
}
/* During a right-panel exit, reserve its final (closed) layout immediately while
   the real panel finishes its native lifecycle as a fixed compositor layer. */
html[data-claude-studio] ms-right-side-panel[data-cs-panel-exit] {
  position: fixed !important;
  left: var(--cs-panel-left) !important;
  top: var(--cs-panel-top) !important;
  width: var(--cs-panel-width) !important;
  height: var(--cs-panel-height) !important;
  right: auto !important;
  z-index: 20;
  pointer-events: none !important;
}
@media (prefers-reduced-motion: reduce) {
  html[data-claude-studio] ms-agent-activity-steps .natural-trace :is(.collapsible-wrapper, .step-expand-icon, .step-item) {
    animation: none !important;
    transition: none !important;
  }
}

/* 彻底隐藏点赞反馈按钮以及模型响应用时秒数小胶囊 (Model run stats) 及底栏 */
.model-run-time-pill,
[dialoglabel="Model run stats"],
html[data-claude-studio] .chat-turn-container.model > .turn-footer {
  display: none !important;
}

/* ==================== 原生 View Transition 圆形扩散动画 (双轨驱动) ==================== */
@keyframes cs-circle-spread {
  from {
    clip-path: circle(0px at var(--cs-circle-x, 90vw) var(--cs-circle-y, 24px));
  }
  to {
    clip-path: circle(var(--cs-circle-r, 2500px) at var(--cs-circle-x, 90vw) var(--cs-circle-y, 24px));
  }
}
::view-transition,
::view-transition-group(root),
::view-transition-image-pair(root) {
  animation: none !important;
  mix-blend-mode: normal !important;
  pointer-events: none !important;
}
::view-transition-old(root) {
  animation: none !important;
  z-index: 1 !important;
  mix-blend-mode: normal !important;
}
::view-transition-new(root) {
  animation: cs-circle-spread var(--cs-anim-duration, 520ms) cubic-bezier(0.22, 1, 0.36, 1) !important;
  z-index: 999999 !important;
  mix-blend-mode: normal !important;
}

/* ==================== 顶栏原生化主题切换与设置控制组 (符合 upstream PR 标准) ==================== */
#claude-studio-theme-group {
  display: inline-flex !important;
  align-items: center !important;
  margin: 0 4px !important;
  vertical-align: middle !important;
  position: relative !important;
}

#claude-studio-theme-toggle {
  appearance: none;
  position: static;
  width: 32px !important;
  min-width: 32px !important;
  height: 32px !important;
  box-sizing: border-box;
  border-radius: 9px !important;
  border: 0 !important;
  background: transparent !important;
  color: var(--cs-muted, inherit) !important;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  box-shadow: none !important;
  transition: background-color 0.2s ease, color 0.2s ease, transform 0.2s ease;
  user-select: none;
  padding: 4px !important;
  margin: 0 !important;
}
#claude-studio-theme-toggle:hover {
  background: var(--cs-soft, rgba(0, 0, 0, 0.06)) !important;
  color: var(--cs-text, inherit) !important;
}
html[data-claude-studio] #claude-studio-theme-toggle:focus-visible { outline-offset: 1px !important; }
#claude-studio-theme-toggle svg {
  display: block;
  width: 18px;
  height: 18px;
  fill: none !important;
  stroke: currentColor !important;
  stroke-width: 2 !important;
  stroke-linecap: round !important;
  stroke-linejoin: round !important;
}

/* Matte preference sheet: restrained surfaces and clear selected states. */
#claude-studio-settings-panel[hidden] { display: none !important; }
#claude-studio-settings-panel {
  position: fixed !important;
  right: 16px !important;
  top: 60px !important;
  width: min(390px, calc(100vw - 32px)) !important;
  max-height: calc(100vh - 80px) !important;
  box-sizing: border-box !important;
  z-index: 2147483647 !important;
  overflow-x: hidden !important;
  overflow-y: auto !important;
  padding: 0 !important;
  border-radius: 16px !important;
  border: 1px solid var(--cs-border) !important;
  background: var(--cs-surface) !important;
  color: var(--cs-text) !important;
  box-shadow: var(--cs-shadow-hover) !important;
  font-family: var(--cs-ui, sans-serif) !important;
  scrollbar-width: thin !important;
  transition: opacity 160ms ease, transform 180ms cubic-bezier(.16, 1, .3, 1) !important;
}
.cs-c-ico { width: 15px; height: 15px; flex: 0 0 auto; fill: none !important; stroke: currentColor !important; stroke-width: 1.8 !important; stroke-linecap: round !important; stroke-linejoin: round !important; }
.cs-c-sheethead {
  position: sticky;
  top: 0;
  z-index: 10;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 15px 16px;
  background: var(--cs-surface);
  border-bottom: 1px solid var(--cs-border-soft);
}
.cs-c-sheethead h3 { margin: 0; font-size: 15px; font-weight: 600; color: inherit; display: flex; align-items: center; gap: 8px; }
.cs-c-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--cs-brand); }
.cs-c-headtools { display: flex; gap: 5px; }
.cs-c-sqbtn {
  width: 30px; height: 30px; padding: 0;
  border: 0; border-radius: 8px;
  background: transparent; color: var(--cs-muted);
  display: grid; place-items: center; cursor: pointer;
}
.cs-c-sqbtn:hover { background: var(--cs-soft); color: var(--cs-text); }
.cs-c-sqbtn.on { background: var(--cs-soft); color: var(--cs-accent-text); }
.cs-c-body { padding: 4px 16px; }
.cs-c-setsec { padding: 13px 0; border: 0; border-bottom: 1px solid var(--cs-border-soft); background: transparent; }
.cs-c-setsec:last-child { border-bottom: 0; }
.cs-c-setsechead { display: flex; align-items: center; gap: 8px; padding: 0 0 10px; }
.cs-c-iconchip { display: grid; place-items: center; color: var(--cs-muted); }
.cs-c-setsechead b { font-size: 13px; font-weight: 500; color: inherit; }
.cs-c-setsechead em { margin-left: auto; font: normal 11.5px/1.5 var(--cs-ui); font-variant-numeric: tabular-nums; color: var(--cs-muted); }
.cs-c-slider-box { display: flex; align-items: center; gap: 10px; padding: 3px 0 10px; }
.cs-c-slider-box input[type="range"] { flex: 1; min-width: 0; accent-color: var(--cs-brand); cursor: pointer; height: 4px; }
.cs-c-tip { font-size: 11.5px; color: var(--cs-muted); white-space: nowrap; font-variant-numeric: tabular-nums; }
.cs-c-seg { display: flex; gap: 6px; flex-wrap: wrap; }
.cs-c-seg button {
  padding: 6px 9px;
  border-radius: 8px;
  border: 1px solid var(--cs-border);
  background: transparent;
  color: var(--cs-muted);
  font-size: 11.5px; font-weight: 500;
  cursor: pointer; white-space: nowrap;
  display: inline-flex; align-items: center; gap: 5px;
  transition: background-color .15s ease, color .15s ease;
}
.cs-c-seg button:hover { background: var(--cs-soft); color: var(--cs-text); }
.cs-c-seg button.on { background: var(--cs-soft); border-color: var(--cs-border-focus); color: var(--cs-accent-text); }
.cs-c-btn-test {
  display: flex; align-items: center; justify-content: center; gap: 6px;
  width: 100%; margin: 10px 0 0; padding: 7px 10px;
  border: 1px solid var(--cs-border); border-radius: 8px;
  background: transparent; color: var(--cs-muted);
  font-size: 11.5px; cursor: pointer;
}
.cs-c-btn-test:hover { background: var(--cs-soft); color: var(--cs-text); }
.cs-c-sheetfoot { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 12px 16px; border-top: 1px solid var(--cs-border-soft); background: var(--cs-surface); }
.cs-c-solidbtn, .cs-c-ghostbtn { display: inline-flex; align-items: center; gap: 6px; padding: 8px 13px; border-radius: 8px; font-size: 12px; font-weight: 500; cursor: pointer; }
.cs-c-solidbtn { border: 1px solid transparent; background: #1F1E1D; color: #FAF9F5; }
html[data-claude-studio][data-cs-theme="dark"] .cs-c-solidbtn { background: #ECEAE4; color: #191918; }
.cs-c-solidbtn:hover { filter: brightness(1.08); }
.cs-c-ghostbtn { border: 1px solid var(--cs-border); background: transparent; color: var(--cs-muted); }
.cs-c-ghostbtn:hover { background: var(--cs-soft); color: var(--cs-text); }

/* Argon continues to own its UI and lifecycle; inherit this theme's surfaces. */
html[data-claude-studio] body #aistudio-g4-popover {
  --g4-panel-bg: var(--cs-surface);
  --g4-card-bg: var(--cs-surface);
  --g4-card-hover: var(--cs-soft);
  --g4-panel-border: var(--cs-border);
  --g4-divider: var(--cs-border-soft);
  --g4-text: var(--cs-text);
  --g4-muted: var(--cs-muted);
  --g4-accent: var(--cs-accent-text);
  --g4-accent-soft: var(--cs-soft);
  --g4-shadow: var(--cs-shadow-hover);
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
}
html[data-claude-studio] #aistudio-g4-popover :is(.g4-thinking-pill[data-active="1"], .g4-apply-btn) { background: var(--cs-action-fill) !important; }
html[data-claude-studio] #aistudio-g4-popover .g4-switch[aria-checked="true"] { background: var(--cs-brand) !important; }

/* Toast 提示条 */
#claude-theme-toast {
  position: fixed;
  bottom: 24px;
  left: 50%;
  transform: translateX(-50%) translateY(20px);
  background: rgba(30, 30, 30, 0.92);
  color: #fff;
  padding: 10px 18px;
  border-radius: 9px;
  font: 13px/1.4 var(--cs-ui);
  box-shadow: 0 4px 18px rgba(0, 0, 0, 0.3);
  z-index: 2147483647 !important;
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.25s ease, transform 0.25s ease;
}
#claude-theme-toast.show {
  opacity: 1;
  transform: translateX(-50%) translateY(0);
}

/* ==================== 安卓 / 移动端触控与小屏布局适配 ==================== */
#claude-studio-theme-toggle {
  touch-action: manipulation !important;
  -webkit-touch-callout: none !important;
  -webkit-tap-highlight-color: transparent !important;
}
#claude-studio-theme-toggle.cs-pressing {
  transform: scale(0.88) !important;
  background: var(--cs-soft, rgba(0, 0, 0, 0.08)) !important;
}
html[data-claude-studio] .chat-view-container:not(.zero-state) ms-autoscroll-container,
html[data-claude-studio] .chat-view-container:not(.zero-state, .side-by-side) :is(ms-code-block pre, ms-cmark-node .table-container),
html[data-claude-studio] .katex-display,
#claude-studio-settings-panel {
  -webkit-overflow-scrolling: touch;
}
#claude-studio-settings-panel {
  max-height: calc(100dvh - 80px - env(safe-area-inset-bottom, 0px)) !important;
  overscroll-behavior: contain !important;
}

@media (max-width: 768px) {
  /* 1. 防止顶部工具栏被挤压换行（修复移动端标题与 token 数竖排挤成乱码） */
  html[data-claude-studio] :is(ms-playground-toolbar, ms-header) {
    min-height: 52px !important;
  }
  html[data-claude-studio] :is(ms-playground-toolbar, ms-header) .toolbar-left {
    flex: 1 1 auto !important;
    min-width: 0 !important;
    overflow: hidden !important;
    gap: 4px !important;
  }
  html[data-claude-studio] :is(ms-playground-toolbar, ms-header) .toolbar-right {
    flex: 0 0 auto !important;
    gap: 2px !important;
  }
  html[data-claude-studio] :is(ms-playground-toolbar, ms-header) .title-tokencount-container {
    min-width: 0 !important;
    flex: 1 1 auto !important;
    overflow: hidden !important;
  }
  html[data-claude-studio] :is(ms-playground-toolbar, ms-header) .title-tokencount-container > *,
  html[data-claude-studio] :is(ms-playground-toolbar, ms-header) .mode-title {
    white-space: nowrap !important;
    overflow: hidden !important;
    text-overflow: ellipsis !important;
    max-width: 100% !important;
  }
  #claude-studio-theme-group {
    margin: 0 1px !important;
  }
  #claude-studio-theme-toggle {
    width: 30px !important;
    min-width: 30px !important;
    height: 30px !important;
  }

  /* 2. 释放手机端左右留白，保留纤细贴边滑动条并确保正文宽裕易读 */
  html[data-claude-studio] .chat-view-container:not(.zero-state) ms-autoscroll-container {
    padding-left: 8px !important;
    padding-right: 22px !important;
  }
  html[data-claude-studio] .chat-view-container:not(.zero-state) .chat-session-content {
    max-width: 100% !important;
    padding-inline: 6px !important;
  }
  html[data-claude-studio] .chat-view-container:not(.zero-state) ms-chat-session > ms-items-scrollbar {
    right: 0 !important;
    width: 22px !important;
  }
  html[data-claude-studio] .chat-view-container:not(.zero-state) ms-items-scrollbar :is(.scrollbar-track, .items-scrollbar-item) {
    width: 22px !important;
  }
  html[data-claude-studio] .chat-view-container:not(.zero-state) ms-items-scrollbar .items-scrollbar-item button {
    width: 20px !important;
    min-width: 20px !important;
  }
  html[data-claude-studio] .chat-turn-container.model {
    padding: 0 4px !important;
  }
  html[data-claude-studio] .chat-turn-container.user.render {
    padding-inline: 4px !important;
  }
  html[data-claude-studio] .chat-turn-container.user.render > .user-prompt-container:not(.virtual-scroll-container),
  html[data-claude-studio] .chat-turn-container.user.render > .user-prompt-container.virtual-scroll-container > .turn-content > ms-prompt-chunk.text-chunk {
    max-width: 92% !important;
    padding: 11px 17px !important;
  }
  html[data-claude-studio] :is(ms-cmark-node, .markdown) pre {
    padding: 12px !important;
  }

  /* 3. 手机端双行输入卡片、虚拟键盘高度与安全区适配 */
  html[data-claude-studio]:not([data-cs-home]) .chunk-editor-main > footer > ms-prompt-box {
    width: calc(100% - 20px) !important;
    max-width: 100% !important;
  }
  html[data-claude-studio]:not([data-cs-home]) ms-prompt-box textarea {
    max-height: 26dvh !important;
  }
  html[data-claude-studio][data-cs-home] ms-prompt-box .prompt-box-container { padding: 13px 11px 10px !important; }
  html[data-claude-studio] ms-prompt-box .buttons-row { column-gap: 4px !important; row-gap: 8px !important; }
  html[data-claude-studio] ms-prompt-box .button-row-left { gap: 2px !important; }
  html[data-claude-studio] ms-prompt-box .button-wrapper { gap: 4px !important; margin-left: auto; }
  html[data-claude-studio] ms-prompt-box :is(ms-add-media-button, ms-paid-api-key-button, ms-stt-button, ms-run-button) { flex-shrink: 0; }
  html[data-claude-studio]:not([data-cs-home]) #claude-studio-model {
    max-width: clamp(90px, 25vw, 138px) !important;
    font-size: 11.5px !important;
    padding: 4px 5px !important;
  }
  html[data-claude-studio] ms-prompt-box ms-run-button button[data-cs-send] {
    width: 32px !important;
    min-width: 32px !important;
    height: 32px !important;
  }

  /* 4. 手机端居中极简首页适配 */
  html[data-claude-studio][data-cs-home] ms-prompt-box textarea { min-height: 62px !important; }
  html[data-claude-studio][data-cs-home] .chunk-editor-main {
    padding-bottom: calc(8vh + env(safe-area-inset-bottom, 0px)) !important;
  }
  html[data-claude-studio][data-cs-home] .chat-container {
    padding: 0 14px !important;
  }
  html[data-claude-studio][data-cs-home] .chunk-editor-main > footer {
    width: calc(100% - 48px) !important;
    max-width: 740px !important;
  }
  html[data-claude-studio][data-cs-home] #claude-studio-welcome {
    gap: 8px !important;
    padding: 0 0 20px !important;
  }
  #claude-studio-welcome .cs-sun {
    width: clamp(28px, 8vw, 42px);
    height: clamp(28px, 8vw, 42px);
  }
  #claude-studio-welcome h2 {
    font-size: clamp(22px, 6.2vw, 34px) !important;
    text-align: center !important;
  }
  html[data-claude-studio] #claude-studio-starters button {
    padding: 8px 11px !important;
  }

  /* 5. 手机端设置面板与 Toast 轻提示 */
  .cs-c-sqbtn {
    width: 34px !important;
    height: 34px !important;
  }
  .cs-c-seg button {
    min-height: 34px !important;
    padding: 6px 12px !important;
  }
  #claude-theme-toast {
    bottom: calc(86px + env(safe-area-inset-bottom, 0px)) !important;
    max-width: calc(100vw - 28px) !important;
    text-align: center !important;
  }
}
`;

    function showToast(message) {
        let toast = document.getElementById('claude-theme-toast');
        if (!toast) {
            toast = document.createElement('div');
            toast.id = 'claude-theme-toast';
            const toastHost = document.documentElement || document.body;
            toastHost.appendChild(toast);
        }
        toast.textContent = message;
        toast.classList.add('show');
        clearTimeout(toast._timer);
        toast._timer = setTimeout(() => {
            toast.classList.remove('show');
        }, 2600);
    }

    function applyChatWidth() {
        const root = document.documentElement;
        if (root) {
            if (root.style.getPropertyValue('--cs-chat-width') !== chatWidth) root.style.setProperty('--cs-chat-width', chatWidth);
        }
    }

    function setChatWidth(width, { notify = true } = {}) {
        if (!width) return;
        chatWidth = width;
        writePref(KEY_CHAT_WIDTH, width);
        applyChatWidth();
        updateSettingsPanelUi();
        const desc = width === '760px' ? '紧凑原版' : (width === '960px' ? '舒适宽屏' : (width === '1120px' ? '超宽代码' : '100% 满屏'));
        if (notify) showToast(`对话区宽度已设为【${width}】(${desc})`);
    }

    function applyReadingFont() {
        const root = document.documentElement;
        if (!root) return;
        if (enabled) {
            if (root.getAttribute('data-cs-font') !== readingFont) root.setAttribute('data-cs-font', readingFont);
        } else {
            root.removeAttribute('data-cs-font');
        }
    }

    function setReadingFont(font) {
        if (!['serif', 'sans'].includes(font)) return;
        readingFont = font;
        writePref(KEY_READING_FONT, font);
        applyReadingFont();
        updateSettingsPanelUi();
    }

    function applyThemeClasses() {
        const root = document.documentElement;
        if (!root) return;
        root.toggleAttribute('data-claude-studio', enabled);
        if (enabled && currentTheme === 'dark') {
            if (root.getAttribute('data-cs-theme') !== 'dark') root.setAttribute('data-cs-theme', 'dark');
            if (root.style.colorScheme !== 'dark') root.style.colorScheme = 'dark';
        } else {
            root.removeAttribute('data-cs-theme');
            if (root.style.colorScheme !== 'light') root.style.colorScheme = 'light';
        }
        applyChatWidth();
        applyReadingFont();
    }

    // 同步 AI Studio 原生设置与 Angular Signal
    function syncNativeGoogleTheme(theme) {
        if (!['dark', 'light'].includes(theme)) return;
        try {
            const raw = window.localStorage.getItem('theme');
            const data = raw ? JSON.parse(raw) : {};
            if (data.theme !== theme) {
                data.theme = theme;
                window.localStorage.setItem('theme', JSON.stringify(data));
                window.dispatchEvent(new StorageEvent('storage', { key: 'theme', newValue: JSON.stringify(data) }));
            }
        } catch (_) {}

        if (document.body) {
            if (theme === 'dark') {
                document.body.classList.add('dark-theme');
                document.body.classList.remove('light-theme');
            } else {
                document.body.classList.remove('dark-theme');
                document.body.classList.add('light-theme');
            }
        }

        // 尝试触发 Angular Signal
        try {
            const targets = document.querySelectorAll('app-root, ms-app, ms-navbar-v2, ms-playground-toolbar');
            for (const el of targets) {
                const ctx = el.__ngContext__;
                if (!ctx) continue;
                const items = Array.isArray(ctx) ? ctx : [ctx];
                for (const item of items) {
                    if (!item || typeof item !== 'object') continue;
                    if (item.theme && typeof item.theme.set === 'function') {
                        item.theme.set(theme);
                        return;
                    }
                    if (item.Va && item.Va.theme && typeof item.Va.theme.set === 'function') {
                        item.Va.theme.set(theme);
                        return;
                    }
                }
            }
        } catch (_) {}
    }

    // 设置默认启动主题
    function setDefaultTheme(theme, { notify = true } = {}) {
        if (!['dark', 'light'].includes(theme)) return;
        configuredDefault = theme;
        currentTheme = theme;
        writePref(KEY_DEFAULT_THEME, theme);
        writePref(KEY_THEME, theme);
        applyThemeClasses();
        createOrUpdateToggleBtn();
        syncNativeGoogleTheme(theme);
        if (notify) showToast(`已将【${theme === 'dark' ? 'Claude 暗黑主题' : '暖纸浅色主题'}】设为启动默认主题！`);
    }

    // 创建或更新顶栏原生风格主题切换按钮（鼠标靠近自动开面板，离开自动关，点击切换主题）
    function createOrUpdateToggleBtn() {
        if (!enabled) {
            document.getElementById('claude-studio-theme-group')?.remove();
            document.getElementById('claude-studio-speed-badge')?.remove();
            closeSettingsPanel();
            return;
        }

        // 彻底清理历史残留胶囊与设置按钮
        document.getElementById('claude-studio-speed-badge')?.remove();
        document.getElementById('claude-studio-settings-toggle')?.remove();

        let group = document.getElementById('claude-studio-theme-group');
        let btn = document.getElementById('claude-studio-theme-toggle');

        if (!group) {
            group = document.createElement('div');
            group.id = 'claude-studio-theme-group';
        }

        if (!btn) {
            btn = document.createElement('button');
            btn.id = 'claude-studio-theme-toggle';
            btn.type = 'button';
            btn.className = 'ms-button-icon ms-button-borderless';
            group.appendChild(btn);
        }

        // 手势分流绑定：轻点/左键切主题，右键 / Alt+左键 / 移动端长按唤出设置，快捷键 Alt+C
        if (!btn.hasAttribute('data-cs-bound')) {
            btn.setAttribute('data-cs-bound', '1');
            let pressTimer = null;
            let pressStart = null;
            let suppressNextClick = false;
            let longPressHandledAt = 0;

            const cancelLongPress = () => {
                if (pressTimer) {
                    clearTimeout(pressTimer);
                    pressTimer = null;
                }
                pressStart = null;
                btn.classList.remove('cs-pressing');
            };

            // 1. 触控端长按（420ms）唤起或关闭设置面板，兼容安卓手机无鼠标右键的场景
            btn.addEventListener('pointerdown', (e) => {
                if (e.pointerType !== 'touch' && e.pointerType !== 'pen') return;
                cancelLongPress();
                pressStart = { x: e.clientX, y: e.clientY };
                btn.classList.add('cs-pressing');
                pressTimer = setTimeout(() => {
                    pressTimer = null;
                    btn.classList.remove('cs-pressing');
                    suppressNextClick = true;
                    longPressHandledAt = Date.now();
                    try { navigator.vibrate?.(15); } catch (_) {}
                    toggleSettingsPanel();
                }, 420);
            }, { passive: true });

            btn.addEventListener('pointermove', (e) => {
                if (!pressStart || !pressTimer) return;
                if (Math.hypot(e.clientX - pressStart.x, e.clientY - pressStart.y) > 10) {
                    cancelLongPress();
                }
            }, { passive: true });

            btn.addEventListener('pointerup', cancelLongPress, { passive: true });
            btn.addEventListener('pointercancel', cancelLongPress, { passive: true });

            // 2. 右键单击直接唤起或关闭设置面板，阻止原生浏览器右键菜单
            btn.addEventListener('contextmenu', (e) => {
                e.preventDefault();
                e.stopPropagation();
                // 避免移动端长按同时触发 pointer 定时器与 contextmenu 导致面板闪开闪关
                if (Date.now() - longPressHandledAt < 700) return;
                cancelLongPress();
                suppressNextClick = true;
                toggleSettingsPanel();
            });

            // 3. 左键/轻点：若按住 Alt 键直接打开设置面板，否则执行顺畅的主题切换扩散动画
            btn.addEventListener('click', (event) => {
                if (suppressNextClick) {
                    suppressNextClick = false;
                    event.preventDefault();
                    event.stopPropagation();
                    return;
                }
                if (event.altKey) {
                    event.preventDefault();
                    event.stopPropagation();
                    toggleSettingsPanel();
                    return;
                }
                toggleThemeWithAnimation(event);
            });
        }

        const isDark = currentTheme === 'dark';
        const label = isDark ? '切换到暖纸浅色主题（长按打开偏好设置）' : '切换到 Claude 暗黑主题（长按打开偏好设置）';
        if (btn.getAttribute('aria-label') !== label) btn.setAttribute('aria-label', label);
        if (btn.getAttribute('aria-pressed') !== String(isDark)) btn.setAttribute('aria-pressed', String(isDark));
        const title = isDark
            ? '当前：Claude 暗黑模式\n• 轻点 / 左键点击：切换到暖纸浅色\n• 长按 / 右键点击 / Alt+点击：打开偏好设置\n• 快捷键：Alt+C'
            : '当前：暖纸浅色模式\n• 轻点 / 左键点击：切换到 Claude 暗黑\n• 长按 / 右键点击 / Alt+点击：打开偏好设置\n• 快捷键：Alt+C';
        if (btn.title !== title) btn.title = title;

        if (btn.dataset.themeIcon !== currentTheme || !btn.querySelector('svg')) {
            const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
            svg.setAttribute('viewBox', '0 0 24 24');
            svg.setAttribute('width', '18');
            svg.setAttribute('height', '18');
            svg.setAttribute('aria-hidden', 'true');
            svg.setAttribute('fill', 'none');
            svg.setAttribute('stroke', 'currentColor');
            svg.setAttribute('stroke-width', '2');
            svg.setAttribute('stroke-linecap', 'round');
            svg.setAttribute('stroke-linejoin', 'round');

            if (isDark) {
                // 太阳图标（带 8 条发散光芒射线，用于切换到浅色暖纸主题）
                const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
                circle.setAttribute('cx', '12'); circle.setAttribute('cy', '12'); circle.setAttribute('r', '4');
                circle.setAttribute('fill', 'none');
                circle.setAttribute('stroke', 'currentColor');
                circle.setAttribute('stroke-width', '2');

                const rays = document.createElementNS('http://www.w3.org/2000/svg', 'path');
                rays.setAttribute('d', 'M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41');
                rays.setAttribute('fill', 'none');
                rays.setAttribute('stroke', 'currentColor');
                rays.setAttribute('stroke-width', '2');
                rays.setAttribute('stroke-linecap', 'round');

                svg.append(circle, rays);
            } else {
                // 月亮图标（优雅新月，用于切换到 Claude 暗黑主题）
                const crescent = document.createElementNS('http://www.w3.org/2000/svg', 'path');
                crescent.setAttribute('d', 'M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z');
                crescent.setAttribute('fill', 'none');
                crescent.setAttribute('stroke', 'currentColor');
                crescent.setAttribute('stroke-width', '2');
                crescent.setAttribute('stroke-linecap', 'round');
                crescent.setAttribute('stroke-linejoin', 'round');

                svg.appendChild(crescent);
            }
            btn.replaceChildren(svg);
            btn.dataset.themeIcon = currentTheme;
        }

        // 精准嵌入右侧原生顶栏工具栏（与 share、tune 等图标融为一体）
        const candidateToolbar = document.querySelector('ms-playground-toolbar .toolbar-right, ms-header .toolbar-right, ms-navbar-v2 .toolbar-right');
        // Toolbar identity is structural; reading its bounds after DOM writes
        // forced a layout on every streamed chunk and disclosure update.
        const isValidTopToolbar = Boolean(candidateToolbar?.isConnected);

        if (isValidTopToolbar) {
            if (group.parentElement !== candidateToolbar) {
                candidateToolbar.prepend(group);
            }
            group.style.removeProperty('position');
            group.style.removeProperty('top');
            group.style.removeProperty('right');
            group.style.removeProperty('z-index');
        } else {
            // 工具栏未就绪或处于首页欢迎状态时，牢固置于视口右上角
            const host = document.body || document.documentElement;
            if (group.parentElement !== host && host) {
                host.appendChild(group);
            }
            group.style.setProperty('position', 'fixed', 'important');
            group.style.setProperty('top', '12px', 'important');
            group.style.setProperty('right', '24px', 'important');
            group.style.setProperty('z-index', '2147483000', 'important');
        }
    }

    // ==================== 真正渐进式颜色替换扩散动画 (View Transition) ====================
    function toggleThemeWithAnimation(event) {
        if (isThemeTransitioning) {
            // 若扩散动画正在缓慢运行中（如 0.1x 慢动作），再次点击可立即瞬间完成跳过
            try {
                if (activeThemeTransition?.skipTransition) {
                    activeThemeTransition.skipTransition();
                } else if (document.activeViewTransition?.skipTransition) {
                    document.activeViewTransition.skipTransition();
                }
            } catch (_) {}
            activeThemeTransition = null;
            isThemeTransitioning = false;
            return;
        }
        isThemeTransitioning = true;

        const nextTheme = currentTheme === 'dark' ? 'light' : 'dark';

        const btn = document.getElementById('claude-studio-theme-toggle');
        const rect = btn?.getBoundingClientRect();

        // 精确定位按钮中心作为圆心
        const x = rect ? Math.round(rect.left + rect.width / 2) : (window.innerWidth - 68);
        const y = rect ? Math.round(rect.top + rect.height / 2) : 28;

        // 计算覆盖视口所有四角所需的最大外接圆半径
        const endRadius = Math.ceil(Math.hypot(
            Math.max(x, window.innerWidth - x),
            Math.max(y, window.innerHeight - y)
        )) + 50;

        const currentSpeed = Math.min(2.0, Math.max(0.1, Number(animSpeed) || 1.0));
        const duration = Math.round(BASE_DURATION / currentSpeed);
        const easing = 'cubic-bezier(0.22, 1, 0.36, 1)';

        // 关键：将动画位置与时长写入 CSS 变量，确保双轨驱动下扩散动画 100% 播放
        const root = document.documentElement;
        if (root) {
            root.style.setProperty('--cs-circle-x', `${x}px`);
            root.style.setProperty('--cs-circle-y', `${y}px`);
            root.style.setProperty('--cs-circle-r', `${endRadius}px`);
            root.style.setProperty('--cs-anim-duration', `${duration}ms`);
        }

        const performUpdate = () => {
            currentTheme = nextTheme;
            writePref(KEY_THEME, nextTheme);
            applyThemeClasses();
            createOrUpdateToggleBtn();
            syncNativeGoogleTheme(nextTheme);
        };

        // 按钮旋转动画时间与倍速完全联动
        if (btn) {
            const rotDurationMs = Math.round(Math.min(2500, (BASE_DURATION / animSpeed)));
            btn.style.transition = `transform ${rotDurationMs}ms cubic-bezier(0.25, 1, 0.5, 1)`;
            btn.style.transform = nextTheme === 'dark' ? 'rotate(-360deg)' : 'rotate(360deg)';
            setTimeout(() => {
                if (btn) {
                    btn.style.transition = 'none';
                    btn.style.transform = 'none';
                }
            }, rotDurationMs + 50);
        }

        // 不支持 View Transition 或偏好减弱动效时直接应用
        if (!document.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            performUpdate();
            isThemeTransitioning = false;
            return;
        }

        // 原生 View Transition 真正渐进式替换：
        // 底层保留旧主题画面，顶层应用新主题实时渲染，以右上角为圆心扩散，内部是实实在在的新主题 UI，绝非遮挡内容的纯色块！
        try {
            const transition = document.startViewTransition(() => {
                performUpdate();
            });
            activeThemeTransition = transition;
            const safetyTimer = setTimeout(() => {
                isThemeTransitioning = false;
                activeThemeTransition = null;
            }, duration + 600);

            transition.ready.then(() => {
                const anim = document.documentElement.animate([
                    { clipPath: `circle(0px at ${x}px ${y}px)` },
                    { clipPath: `circle(${endRadius}px at ${x}px ${y}px)` }
                ], {
                    duration: duration,
                    easing: easing,
                    pseudoElement: '::view-transition-new(root)'
                });

                const done = () => {
                    clearTimeout(safetyTimer);
                    isThemeTransitioning = false;
                    activeThemeTransition = null;
                };

                anim.onfinish = done;
                anim.oncancel = done;
                transition.finished.then(done).catch(done);
            }).catch(() => {
                clearTimeout(safetyTimer);
                isThemeTransitioning = false;
                activeThemeTransition = null;
            });
        } catch (_) {
            performUpdate();
            isThemeTransitioning = false;
            activeThemeTransition = null;
        }
    }

    // ==================== 即时交互响应器（解决 View Transition 期间点击被阻断问题） ====================
    // 当 View Transition 处于动画中时，浏览器底层默认会阻止真实 DOM 的 hit-test。
    // 如果用户在动画期间点击了页面（例如输入框、按钮、链接）或按下按键，立即瞬间结束动画并恢复真实 DOM 交互，确保 0 延迟响应。
    const interruptThemeTransition = (event) => {
        if (!activeThemeTransition && !document.activeViewTransition) return;
        // 允许主题切换按钮与独立设置面板组件的交互正常进行
        if (event?.target?.closest?.('#claude-studio-theme-toggle') ||
            event?.target?.closest?.('#claude-studio-theme-group') ||
            event?.target?.closest?.('#claude-studio-settings-panel')) {
            return;
        }

        try {
            if (activeThemeTransition?.skipTransition) {
                activeThemeTransition.skipTransition();
            } else if (document.activeViewTransition?.skipTransition) {
                document.activeViewTransition.skipTransition();
            }
        } catch (_) {}
        activeThemeTransition = null;
        isThemeTransitioning = false;

        // 如果用户点击了输入框或其外层容器区域，即刻聚焦输入框，消除首击无响应
        const target = event?.target;
        const x = typeof event.clientX === 'number' ? event.clientX : -1;
        const y = typeof event.clientY === 'number' ? event.clientY : -1;
        const pointEl = (x >= 0 && y >= 0) ? document.elementFromPoint(x, y) : null;
        const promptBox = target?.closest?.('ms-prompt-box') || pointEl?.closest?.('ms-prompt-box');
        if (promptBox || target?.matches?.('textarea, input') || pointEl?.matches?.('textarea, input')) {
            const input = promptBox?.querySelector('textarea[aria-label="Enter a prompt"], textarea') ||
                         (target?.matches?.('textarea, input') ? target : (pointEl?.matches?.('textarea, input') ? pointEl : null));
            if (input && typeof input.focus === 'function') {
                input.focus();
                setTimeout(() => input.focus(), 0);
            }
        }
    };

    window.addEventListener('pointerdown', interruptThemeTransition, { capture: true, passive: true });
    window.addEventListener('mousedown', interruptThemeTransition, { capture: true, passive: true });
    window.addEventListener('keydown', interruptThemeTransition, { capture: true, passive: true });

    // ==================== Claude 偏好设置面板 ====================
    let panelDebounceTimer = null;
    let panelCloseTimer = null;
    let panelLastOpenedAt = 0; // 打开冷却防抖，避免失焦或 pointerdown 误收起
    let isPanelPinned = false; // 是否已固定常驻

    function isPanelOpen() {
        const panel = document.getElementById('claude-studio-settings-panel');
        return Boolean(panel && !panel.hidden && panel.dataset.sheetState === 'open');
    }

    function positionSettingsPanel(panel) {
        if (!panel) panel = document.getElementById('claude-studio-settings-panel');
        if (!panel) return;

        const anchor = document.getElementById('claude-studio-theme-group') || document.getElementById('claude-studio-theme-toggle');
        const vw = window.innerWidth;
        const vh = window.visualViewport?.height || window.innerHeight;
        const panelWidth = Math.min(390, vw - 24);

        // 手机端窄屏居中展开，避免贴偏或溢出屏幕
        if (vw <= 640) {
            const top = anchor?.getBoundingClientRect
                ? Math.min(Math.max(54, Math.round(anchor.getBoundingClientRect().bottom + 8)), Math.max(54, Math.round(vh - 220)))
                : 58;
            const side = Math.max(12, Math.round((vw - panelWidth) / 2));
            panel.style.setProperty('left', `${side}px`, 'important');
            panel.style.setProperty('right', `${side}px`, 'important');
            panel.style.setProperty('top', `${top}px`, 'important');
            panel.style.setProperty('bottom', 'auto', 'important');
            panel.style.setProperty('width', `${panelWidth}px`, 'important');
            return;
        }

        if (anchor && anchor.getBoundingClientRect) {
            const rect = anchor.getBoundingClientRect();
            if (rect.width > 0 && rect.bottom > 0) {
                let right = Math.max(12, Math.round(vw - rect.right));
                let top = Math.round(rect.bottom + 8);
                if (top + 460 > vh && rect.top > 460) {
                    top = Math.max(12, Math.round(rect.top - 8 - 460));
                }

                panel.style.setProperty('right', `${right}px`, 'important');
                panel.style.setProperty('top', `${top}px`, 'important');
                panel.style.setProperty('left', 'auto', 'important');
                panel.style.setProperty('bottom', 'auto', 'important');
                panel.style.setProperty('width', `${panelWidth}px`, 'important');
                return;
            }
        }

        // 锚点尚未渲染或不可用时的兜底右上角稳妥定位
        panel.style.setProperty('right', '16px', 'important');
        panel.style.setProperty('top', '60px', 'important');
        panel.style.setProperty('left', 'auto', 'important');
        panel.style.setProperty('bottom', 'auto', 'important');
        panel.style.setProperty('width', `${panelWidth}px`, 'important');
    }

    function updateSettingsPanelThemeStyles(panel) {
        if (!panel) panel = document.getElementById('claude-studio-settings-panel');
        if (!panel) return;
        // 彻底交由纯 CSS 规则与 CSS 变量统管深浅色外观，移除任何残留行内样式
        panel.style.removeProperty('background');
        panel.style.removeProperty('border');
        panel.style.removeProperty('color');
        panel.style.removeProperty('box-shadow');
    }

    function setAnimSpeed(speed, { notify = true } = {}) {
        speed = Math.min(2.0, Math.max(0.1, Math.round(Number(speed) * 10) / 10));
        animSpeed = speed;
        writePref(KEY_ANIM_SPEED, speed);
        const ms = Math.round(BASE_DURATION / speed);
        const root = document.documentElement;
        if (root) {
            root.style.setProperty('--cs-anim-duration', `${ms}ms`);
        }
        const desc = speed < 1 ? `慢 ${(1 / speed).toFixed(1)} 倍` : (speed > 1 ? `快 ${speed.toFixed(1)} 倍` : '标准');
        if (notify) showToast(`动画速度已设为【${speed.toFixed(1)}x】(${desc}，耗时约 ${ms}ms)`);
        updateSettingsPanelUi();
    }

    function updateSettingsPanelUi() {
        const panel = document.getElementById('claude-studio-settings-panel');
        if (!panel) return;

        // 1. 速度状态更新
        const speedRange = panel.querySelector('#cs-drawer-speed-range');
        const speedText = panel.querySelector('#cs-drawer-speed-text');
        const ms = Math.round(BASE_DURATION / animSpeed);
        if (speedRange) speedRange.value = animSpeed;
        if (speedText) {
            const desc = animSpeed < 1 ? `慢 ${(1 / animSpeed).toFixed(1)} 倍` : (animSpeed > 1 ? `快 ${animSpeed.toFixed(1)} 倍` : '标准');
            speedText.textContent = `${animSpeed.toFixed(1)}x (${ms}ms)`;
        }
        panel.querySelectorAll('#cs-drawer-speed-presets button').forEach(b => {
            const sp = Number(b.dataset.speed);
            const active = Math.abs(sp - animSpeed) < 0.05;
            b.classList.toggle('active', active);
            b.classList.toggle('on', active);
        });

        // 2. 宽度状态更新
        const widthText = panel.querySelector('#cs-drawer-width-text');
        if (widthText) {
            widthText.textContent = `${chatWidth}`;
        }
        panel.querySelectorAll('#cs-drawer-width-presets button').forEach(b => {
            const w = b.dataset.width;
            const active = (w === chatWidth);
            b.classList.toggle('active', active);
            b.classList.toggle('on', active);
        });

        // 3. 启动默认主题状态更新
        const themeText = panel.querySelector('#cs-drawer-theme-text');
        if (themeText) {
            themeText.textContent = configuredDefault === 'dark' ? '暗黑模式' : '暖纸浅色';
        }
        panel.querySelectorAll('#cs-drawer-theme-presets button[data-default-theme]').forEach(b => {
            const t = b.dataset.defaultTheme;
            const active = (t === configuredDefault);
            b.classList.toggle('active', active);
            b.classList.toggle('on', active);
        });

        // Reading font is independent of UI, user messages, Thought and code.
        const fontText = panel.querySelector('#cs-drawer-font-text');
        if (fontText) fontText.textContent = readingFont === 'sans' ? '现代无衬线' : '经典衬线';
        panel.querySelectorAll('#cs-drawer-font-presets button[data-reading-font]').forEach(button => {
            const active = button.dataset.readingFont === readingFont;
            button.classList.toggle('on', active);
            button.setAttribute('aria-pressed', String(active));
        });

        // 4. 固定按钮状态更新
        const pinBtn = panel.querySelector('#cs-drawer-btn-pin');
        if (pinBtn) {
            pinBtn.setAttribute('aria-pressed', String(isPanelPinned));
            pinBtn.classList.toggle('on', isPanelPinned);
            pinBtn.title = isPanelPinned ? '已固定常驻（点击外部不收起）' : '固定常驻面板（点击外部不收起）';
        }
    }

    function ensureSettingsPanel() {
        let panel = document.getElementById('claude-studio-settings-panel');
        const host = document.body || document.documentElement;

        if (!panel) {
            panel = document.createElement('div');
            panel.id = 'claude-studio-settings-panel';
            panel.hidden = true;
            panel.style.display = 'none';
            panel.setAttribute('role', 'region');
            panel.setAttribute('aria-label', 'Claude 偏好设置面板');
            panel.dataset.sheetState = 'closed';

            setSafeHTML(panel, `
                <div class="cs-c-sheethead">
                    <h3><span class="cs-c-dot"></span>Claude 偏好设置</h3>
                    <div class="cs-c-headtools">
                        <button type="button" class="cs-c-sqbtn" id="cs-drawer-btn-pin" title="固定常驻面板（点击外部不收起）" aria-label="固定面板" aria-pressed="false">
                            <svg class="cs-c-ico" viewBox="0 0 24 24"><path d="M16 3l5 5-1.5 1.5-1.5-1.5-4 4v5l-2 2-2-2v-5l-4-4L4.5 9.5 3 8l5-5 8 0z"/><line x1="12" y1="15" x2="12" y2="22"/></svg>
                        </button>
                        <button type="button" class="cs-c-sqbtn" id="cs-drawer-btn-close-header" title="关闭面板 (Esc)" aria-label="关闭">
                            <svg class="cs-c-ico" viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                        </button>
                    </div>
                </div>

                <div class="cs-c-body">
                    <!-- 卡片 1：过渡动效与调速 -->
                    <section class="cs-c-setsec">
                        <div class="cs-c-setsechead">
                            <span class="cs-c-iconchip">
                                <svg class="cs-c-ico" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                            </span>
                            <b>过渡动效与调速</b>
                            <em id="cs-drawer-speed-text">1.0x (520ms)</em>
                        </div>
                        <div class="cs-c-slider-box">
                            <span class="cs-c-tip">0.1x (慢)</span>
                            <input type="range" id="cs-drawer-speed-range" min="0.1" max="2.0" step="0.1" value="${animSpeed}">
                            <span class="cs-c-tip">2.0x (快)</span>
                        </div>
                        <div class="cs-c-seg" id="cs-drawer-speed-presets">
                            <button type="button" data-speed="0.1">0.1x 慢动</button>
                            <button type="button" data-speed="0.5">0.5x 舒缓</button>
                            <button type="button" data-speed="1.0">1.0x 标准</button>
                            <button type="button" data-speed="2.0">2.0x 极速</button>
                        </div>
                        <button type="button" class="cs-c-btn-test" id="cs-drawer-btn-test-anim">
                            <svg class="cs-c-ico" viewBox="0 0 24 24"><polygon points="5 3 19 12 5 21 5 3"/></svg>
                            立即测试扩散动效
                        </button>
                    </section>

                    <!-- 卡片 2：对话区最大排版宽度 -->
                    <section class="cs-c-setsec">
                        <div class="cs-c-setsechead">
                            <span class="cs-c-iconchip">
                                <svg class="cs-c-ico" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="9" y1="3" x2="9" y2="21"/><line x1="15" y1="3" x2="15" y2="21"/></svg>
                            </span>
                            <b>对话区最大排版宽度</b>
                            <em id="cs-drawer-width-text">${chatWidth}</em>
                        </div>
                        <div class="cs-c-seg" id="cs-drawer-width-presets">
                            <button type="button" data-width="760px">760px 紧凑</button>
                            <button type="button" data-width="960px">960px 宽适</button>
                            <button type="button" data-width="1120px">1120px 宽展</button>
                            <button type="button" data-width="100%">100% 满屏</button>
                        </div>
                    </section>

                    <section class="cs-c-setsec">
                        <div class="cs-c-setsechead">
                            <span class="cs-c-iconchip">
                                <svg class="cs-c-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 18 8 5l5 13M5 13h6M16 10c4-2 5 1 5 4v4m0-5c-7-1-7 6 0 3"/></svg>
                            </span>
                            <b>正文字体风格</b>
                            <em id="cs-drawer-font-text">${readingFont === 'sans' ? '现代无衬线' : '经典衬线'}</em>
                        </div>
                        <div class="cs-c-seg" id="cs-drawer-font-presets" role="group" aria-label="正文字体风格">
                            <button type="button" data-reading-font="serif" aria-pressed="false">Claude 经典衬线</button>
                            <button type="button" data-reading-font="sans" aria-pressed="false">现代无衬线</button>
                        </div>
                    </section>

                    <!-- 卡片 3：启动默认外观 -->
                    <section class="cs-c-setsec">
                        <div class="cs-c-setsechead">
                            <span class="cs-c-iconchip">
                                <svg class="cs-c-ico" viewBox="0 0 24 24"><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>
                            </span>
                            <b>启动默认外观</b>
                            <em id="cs-drawer-theme-text">${configuredDefault === 'dark' ? '暗黑模式' : '暖纸浅色'}</em>
                        </div>
                        <div class="cs-c-seg" id="cs-drawer-theme-presets">
                            <button type="button" data-default-theme="dark">
                                <svg class="cs-c-ico" viewBox="0 0 24 24"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>
                                默认暗黑
                            </button>
                            <button type="button" data-default-theme="light">
                                <svg class="cs-c-ico" viewBox="0 0 24 24"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>
                                默认暖纸
                            </button>
                            <button type="button" id="cs-drawer-btn-current-default">
                                <svg class="cs-c-ico" viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg>
                                设当前为默认
                            </button>
                        </div>
                    </section>
                </div>

                <div class="cs-c-sheetfoot">
                    <button type="button" class="cs-c-ghostbtn" id="cs-drawer-btn-reset">
                        <svg class="cs-c-ico" viewBox="0 0 24 24"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><polyline points="3 3 3 8 8 8"/></svg>
                        恢复默认
                    </button>
                    <button type="button" class="cs-c-solidbtn" id="cs-drawer-btn-close">
                        <svg class="cs-c-ico" viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg>
                        完成
                    </button>
                </div>
            `);
            host.appendChild(panel);

            // 关闭按钮
            panel.querySelector('#cs-drawer-btn-close-header')?.addEventListener('click', () => closeSettingsPanel(true));
            panel.querySelector('#cs-drawer-btn-close')?.addEventListener('click', () => closeSettingsPanel(true));

            // 固定按钮
            panel.querySelector('#cs-drawer-btn-pin')?.addEventListener('click', () => {
                isPanelPinned = !isPanelPinned;
                updateSettingsPanelUi();
                showToast(isPanelPinned ? '📌 面板已固定常驻（点击外部不收起）' : '已取消固定，点击外部区域可收起');
            });

            // 滑块拖动事件
            const range = panel.querySelector('#cs-drawer-speed-range');
            range?.addEventListener('input', () => {
                const val = Math.round(Number(range.value) * 10) / 10;
                animSpeed = val;
                updateSettingsPanelUi();
                if (panelDebounceTimer) clearTimeout(panelDebounceTimer);
                panelDebounceTimer = setTimeout(() => {
                    setAnimSpeed(val);
                }, 140);
            });

            // 速度预设点击
            panel.querySelectorAll('#cs-drawer-speed-presets button').forEach(b => {
                b.addEventListener('click', () => {
                    if (panelDebounceTimer) clearTimeout(panelDebounceTimer);
                    const sp = Number(b.dataset.speed);
                    setAnimSpeed(sp);
                });
            });

            // 宽度预设点击
            panel.querySelectorAll('#cs-drawer-width-presets button').forEach(b => {
                b.addEventListener('click', () => {
                    const w = b.dataset.width;
                    setChatWidth(w);
                });
            });

            panel.querySelectorAll('#cs-drawer-font-presets button[data-reading-font]').forEach(button => {
                button.addEventListener('click', () => setReadingFont(button.dataset.readingFont));
            });

            // 启动主题预设点击
            panel.querySelectorAll('#cs-drawer-theme-presets button[data-default-theme]').forEach(b => {
                b.addEventListener('click', () => {
                    const t = b.dataset.defaultTheme;
                    setDefaultTheme(t);
                    updateSettingsPanelUi();
                });
            });

            panel.querySelector('#cs-drawer-btn-current-default')?.addEventListener('click', () => {
                setDefaultTheme(currentTheme);
                updateSettingsPanelUi();
            });

            // 测试动画按钮
            panel.querySelector('#cs-drawer-btn-test-anim')?.addEventListener('click', (e) => {
                closeSettingsPanel(true);
                setTimeout(() => {
                    toggleThemeWithAnimation(e);
                }, 180);
            });

            // 恢复推荐设置按钮 (1.0x / 960px / dark)
            panel.querySelector('#cs-drawer-btn-reset')?.addEventListener('click', () => {
                if (panelDebounceTimer) clearTimeout(panelDebounceTimer);
                setAnimSpeed(1.0, { notify: false });
                setChatWidth('960px', { notify: false });
                setDefaultTheme('dark', { notify: false });
                setReadingFont('serif');
                showToast('已恢复推荐设置 (1.0x / 960px / 暗黑模式 / 经典衬线)');
            });
        } else if (panel.parentElement !== host) {
            host.appendChild(panel);
        }
        return panel;
    }

    function openSettingsPanel() {
        try {
            panelLastOpenedAt = Date.now();
            if (panelCloseTimer) {
                clearTimeout(panelCloseTimer);
                panelCloseTimer = null;
            }
            const panel = ensureSettingsPanel();
            if (!panel) return;

            if (panel._anim) {
                try { panel._anim.cancel(); } catch (_) {}
                panel._anim = null;
            }

            updateSettingsPanelThemeStyles(panel);
            updateSettingsPanelUi();
            panel.dataset.sheetState = 'open';
            panel.hidden = false;
            panel.style.setProperty('display', 'block', 'important');
            panel.style.setProperty('pointer-events', 'auto', 'important');
            panel.classList.add('open');
            positionSettingsPanel(panel);

            if (typeof panel.animate === 'function' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
                panel._anim = panel.animate([
                    { transform: 'translateY(-10px) scale(0.96)', opacity: 0 },
                    { transform: 'translateY(0) scale(1)', opacity: 1 }
                ], {
                    duration: 180,
                    easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
                    fill: 'both'
                });
                panel._anim.finished.then(() => {
                    if (panel._anim) {
                        try { panel._anim.cancel(); } catch (_) {}
                        panel._anim = null;
                    }
                    panel.style.opacity = '1';
                    panel.style.transform = 'none';
                }).catch(() => {});
            } else {
                panel.style.opacity = '1';
                panel.style.transform = 'none';
            }
        } catch (err) {
            console.error('[Claude Theme] openSettingsPanel 异常:', err);
        }
    }

    function closeSettingsPanel(force = false) {
        if (panelCloseTimer) {
            clearTimeout(panelCloseTimer);
            panelCloseTimer = null;
        }
        const panel = document.getElementById('claude-studio-settings-panel');
        if (!panel || panel.hidden || panel.dataset.sheetState === 'closed') return;

        // 若已固定且非强制关闭（如点击关闭按钮为强制），则保持常驻
        if (isPanelPinned && !force) return;

        panel.dataset.sheetState = 'closing';

        if (panel._anim) {
            try { panel._anim.cancel(); } catch (_) {}
            panel._anim = null;
        }

        const finishHide = () => {
            if (panelCloseTimer) {
                clearTimeout(panelCloseTimer);
                panelCloseTimer = null;
            }
            if (panel.dataset.sheetState !== 'closing') return;

            panel.hidden = true;
            panel.style.setProperty('display', 'none', 'important');
            panel.style.setProperty('pointer-events', 'none', 'important');
            panel.classList.remove('open');
            panel.dataset.sheetState = 'closed';
            panel._anim = null;
        };

        if (force) {
            finishHide();
            return;
        }

        if (typeof panel.animate === 'function' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            panel.style.setProperty('pointer-events', 'none', 'important');
            panel._anim = panel.animate([
                { transform: 'translateY(0) scale(1)', opacity: 1 },
                { transform: 'translateY(-8px) scale(0.96)', opacity: 0 }
            ], {
                duration: 150,
                easing: 'cubic-bezier(0.32, 0.72, 0, 1)',
                fill: 'both'
            });
            panel._anim.finished.then(() => {
                if (panel.dataset.sheetState === 'closing') finishHide();
            }).catch(() => {});
            panelCloseTimer = setTimeout(finishHide, 180);
        } else {
            finishHide();
        }
    }

    function toggleSettingsPanel(force) {
        if (typeof force === 'boolean') {
            force ? openSettingsPanel() : closeSettingsPanel(true);
            return;
        }
        if (isPanelOpen()) {
            closeSettingsPanel(true);
        } else {
            openSettingsPanel();
        }
    }

    // 窗口尺寸、移动端软键盘视口或滚动变动时实时重新吸附位置
    window.addEventListener('resize', () => {
        if (isPanelOpen()) positionSettingsPanel();
    }, { passive: true });
    window.visualViewport?.addEventListener('resize', () => {
        if (isPanelOpen()) positionSettingsPanel();
    }, { passive: true });
    window.addEventListener('scroll', () => {
        if (isPanelOpen()) positionSettingsPanel();
    }, { passive: true });

    // 点击页面外部区域时收起面板（仿 LDFC onDoc 机制，带打开冷却保护与 Pin 固定豁免）
    document.addEventListener('pointerdown', (e) => {
        const panel = document.getElementById('claude-studio-settings-panel');
        if (!panel || panel.hidden || panel.dataset.sheetState === 'closed') return;
        if (isPanelPinned) return;

        // 刚打开 450ms 内忽略外部点击，防止由打开事件引起的失焦或穿透误关
        if (Date.now() - panelLastOpenedAt < 450) return;

        const path = e.composedPath ? e.composedPath() : [];
        const btn = document.getElementById('claude-studio-theme-toggle');
        const group = document.getElementById('claude-studio-theme-group');

        if (path.includes(panel) || (btn && path.includes(btn)) || (group && path.includes(group))) {
            return;
        }
        closeSettingsPanel(false);
    }, true);

    // 键盘 Escape 收起面板，快捷键 Alt+C 切换面板
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            if (isPanelOpen()) {
                e.preventDefault();
                closeSettingsPanel(true);
            }
        } else if ((e.altKey && (e.key === 'c' || e.key === 'C')) || 
                   (e.ctrlKey && e.altKey && (e.key === 'c' || e.key === 'C'))) {
            e.preventDefault();
            toggleSettingsPanel();
        }
    }, true);

    // ==================== 100% 还原图一：输入框增强、占位符与快捷胶囊 ====================
    let lastModelName = '选择模型';
    const nativeModelButton = () => [...document.querySelectorAll('ms-run-settings button')]
        .find(el => /gemini-[\w.-]+/i.test(el.textContent || ''));

    async function openModelPicker() {
        const native = nativeModelButton();
        if (native) {
            native.click();
            return;
        }
        document.querySelector('button[aria-label="Toggle run settings panel"]')?.click();
        const end = Date.now() + 4000;
        while (Date.now() < end) {
            const btn = nativeModelButton();
            if (btn) { btn.click(); return; }
            await new Promise(r => setTimeout(r, 100));
        }
    }

    const observedRunHosts = new WeakSet();
    function syncRunButton(run) {
        if (!run) return;
        const ariaLabel = (run.getAttribute('aria-label') || '').trim();
        const label = (run.querySelector('.run-button-label')?.textContent || ariaLabel || run.textContent || '').trim();
        const isStop = /^(?:Stop|停止|终止)/i.test(ariaLabel) || /^(?:Stop|停止|终止)/i.test(label);
        const isSend = !isStop && /^(?:Run|跑|运行)/i.test(label);
        if (run.hasAttribute('data-cs-send') !== isSend) run.toggleAttribute('data-cs-send', isSend);
    }

    function observeRunState(prompt) {
        const host = prompt.querySelector('ms-run-button');
        if (!host) return;
        syncRunButton(host.querySelector('button'));
        if (observedRunHosts.has(host)) return;
        observedRunHosts.add(host);
        new MutationObserver(() => syncRunButton(host.querySelector('button'))).observe(host, {
            subtree: true, childList: true, characterData: true,
            attributes: true, attributeFilter: ['aria-label']
        });
    }

    function enhanceComposer(prompt) {
        const nativeModel = nativeModelButton();
        if (nativeModel) {
            const name = (nativeModel.textContent || '').split('gemini-')[0].replace(/\s+/g, ' ').trim();
            if (name) lastModelName = name;
        }

        // 1. 占位符修改为 Claude 风格「给 Gemini 发消息…」
        const textarea = prompt.querySelector('textarea[aria-label="Enter a prompt"]');
        if (textarea) {
            if (!textarea.hasAttribute('data-cs-placeholder')) {
                textarea.setAttribute('data-cs-placeholder', textarea.placeholder);
            }
            textarea.placeholder = enabled ? '给 Gemini 发消息…' : textarea.getAttribute('data-cs-placeholder');
            document.documentElement.toggleAttribute('data-cs-draft', !!textarea.value.trim());
        }

        // Only this native component is observed for Run/Stop label changes.
        observeRunState(prompt);

        // 3. 输入框内部右下角挂载模型选择 pill
        const wrapper = prompt.querySelector('.button-wrapper');
        if (wrapper) {
            let picker = wrapper.querySelector('#claude-studio-model');
            if (!picker) {
                picker = document.createElement('button');
                picker.id = 'claude-studio-model';
                picker.type = 'button';
                picker.title = '选择模型';
                picker.setAttribute('aria-label', '选择模型');
                picker.addEventListener('click', openModelPicker);
                wrapper.prepend(picker);
            }
            if (picker.textContent !== lastModelName) picker.textContent = lastModelName;
        }

        // 4. 输入框下方挂载 4 个快捷灵感胶囊（写作、学习、编程、分析）
        const footer = prompt.closest('footer');
        if (footer && !footer.querySelector('#claude-studio-starters')) {
            const starters = document.createElement('div');
            starters.id = 'claude-studio-starters';
            const choices = [
                ['edit_note', '写作', '请帮我润色下面这段文字，保留原意，使表达更清晰自然：\n'],
                ['school', '学习', '请从直觉、定义和一个例子三个层次，帮我理解这个概念：\n'],
                ['code', '编程', '请帮我分析下面的代码，解释其行为并定位问题：\n'],
                ['analytics', '分析', '请帮我分析下面的材料，提炼结论、依据和局限：\n']
            ];
            choices.forEach(([icon, label, value]) => {
                const button = document.createElement('button');
                button.type = 'button';
                button.title = '填入提示，不会自动发送';
                const symbol = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
                symbol.setAttribute('viewBox', '0 0 24 24');
                symbol.setAttribute('width', '17');
                symbol.setAttribute('height', '17');
                symbol.setAttribute('fill', 'none');
                symbol.setAttribute('stroke', 'currentColor');
                symbol.setAttribute('stroke-width', '1.6');
                symbol.setAttribute('stroke-linecap', 'round');
                symbol.setAttribute('stroke-linejoin', 'round');
                symbol.setAttribute('aria-hidden', 'true');
                const paths = {
                    edit_note: 'M4 20h4L20 8l-4-4L4 16v4M13 7l4 4',
                    school: 'M12 5C8 2 3 4 3 4v15s5-2 9 1c4-3 9-1 9-1V4s-5-2-9 1v15',
                    code: 'M8 6l-6 6 6 6M16 6l6 6-6 6M14 4l-4 16',
                    analytics: 'M4 20V12M10 20V4M16 20V9M22 20H2'
                };
                const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
                path.setAttribute('d', paths[icon]);
                symbol.appendChild(path);
                const title = document.createElement('span');
                title.textContent = label;
                button.append(symbol, title);
                button.addEventListener('click', () => {
                    const field = prompt.querySelector('textarea[aria-label="Enter a prompt"]');
                    if (!field) return;
                    if (!field.value.trim()) {
                        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(field, value);
                        field.dispatchEvent(new Event('input', { bubbles: true }));
                    }
                    field.focus();
                    requestUpdate();
                });
                starters.appendChild(button);
            });
            footer.appendChild(starters);
        }
    }

    // ==================== Layout-once interaction motion ====================
    const interactionMotions = new WeakMap();
    const interactionFrames = new WeakMap();
    const panelExitCleanup = new WeakMap();
    const MOTION_MS = 160;
    const MOTION_EASE = 'cubic-bezier(0.2, 0.8, 0.2, 1)';
    const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function stopInteractionMotion(element) {
        interactionMotions.get(element)?.cancel();
        interactionMotions.delete(element);
    }

    function animatePixels(element, frames) {
        if (!element?.isConnected || reducedMotion() || typeof element.animate !== 'function') return;
        stopInteractionMotion(element);
        const animation = element.animate(frames, { duration: MOTION_MS, easing: MOTION_EASE });
        interactionMotions.set(element, animation);
        const clean = () => {
            if (interactionMotions.get(element) === animation) interactionMotions.delete(element);
        };
        animation.finished.then(clean, clean);
    }

    function queueInteractionFrame(key, callback, requireConnected = true, retries = 0) {
        const previous = interactionFrames.get(key);
        if (previous !== undefined) cancelAnimationFrame(previous);
        let attempt = 0;
        const run = () => {
            interactionFrames.delete(key);
            if (!enabled || (requireConnected && !key.isConnected)) return;
            if (callback(attempt) === false && attempt++ < retries) {
                interactionFrames.set(key, requestAnimationFrame(run));
            }
        };
        interactionFrames.set(key, requestAnimationFrame(run));
    }

    function smoothThoughtClick(button) {
        const host = button.closest('ms-chat-turn');
        const answer = host?.nextElementSibling;
        const list = button.closest('.natural-trace')?.querySelector('.steps-list');
        const opening = button.getAttribute('aria-expanded') !== 'true';
        const before = answer?.getBoundingClientRect();
        if (answer) stopInteractionMotion(answer);
        if (list) stopInteractionMotion(list);
        queueInteractionFrame(button, () => {
            if (reducedMotion()) return;
            // Geometry is already final. Only animate the visible part of the
            // displacement; a multi-screen thought must not fly across the page.
            if (answer?.isConnected && before) {
                const after = answer.getBoundingClientRect();
                if (after.bottom > 0 && after.top < window.innerHeight) {
                    const delta = before.top - after.top;
                    const limit = Math.min(160, window.innerHeight * .25);
                    const dy = Math.max(-limit, Math.min(limit, delta));
                    if (Math.abs(dy) > 1) animatePixels(answer, [
                        { transform: `translateY(${dy}px)`, opacity: .75 },
                        { transform: 'translateY(0)', opacity: 1 }
                    ]);
                }
            }
            if (opening && button.getAttribute('aria-expanded') === 'true') {
                animatePixels(list, [
                    { transform: 'translateY(-4px)', opacity: 0 },
                    { transform: 'translateY(0)', opacity: 1 }
                ]);
            }
        });
    }

    function smoothSidebarClick(button) {
        const panel = document.querySelector('ms-right-side-panel');
        const panelBefore = panel?.getBoundingClientRect();
        const columns = [
            document.querySelector('.chat-view-container:not(.zero-state) .chat-session-content'),
            document.querySelector('.chunk-editor-main > footer > ms-prompt-box')
        ].filter(Boolean).map(element => {
            const before = element.getBoundingClientRect();
            stopInteractionMotion(element);
            return { element, before };
        });
        // Angular creates its player one frame after the click. Share one
        // pending operation across both sidebars so a fast reversal wins.
        const motionKey = document.querySelector('.chunk-editor-main') || document.documentElement;
        queueInteractionFrame(motionKey, attempt => {
            const right = document.querySelector('ms-right-side-panel');
            const targets = [
                ...document.querySelectorAll('ms-navbar-v2 .nav-content, .sidebar-overlay'),
                ...(right?.querySelectorAll('.content-container') || [])
            ];
            if (attempt < 3 && !targets.some(target => target.getAnimations().some(animation => animation.playState === 'running'))) return false;
            for (const target of targets) {
                for (const animation of target.getAnimations()) {
                    if (animation.playState !== 'running') continue;
                    const effect = animation.effect;
                    const frames = effect?.getKeyframes();
                    if (!frames?.length) continue;
                    if (reducedMotion()) { animation.finish(); continue; }
                    const widthFrames = frames.filter(frame => frame.width !== undefined);
                    if (target.closest('ms-right-side-panel') && widthFrames.length > 1) {
                        const from = parseFloat(widthFrames[0].width);
                        const to = parseFloat(widthFrames.at(-1).width);
                        if (!Number.isFinite(from) || !Number.isFinite(to) || from === to) continue;
                        const closing = to < from;
                        if (!closing && right) panelExitCleanup.get(right)?.();
                        const width = `${Math.max(from, to)}px`;
                        if (closing && panelBefore && right) {
                            const properties = {
                                '--cs-panel-left': `${panelBefore.left}px`,
                                '--cs-panel-top': `${panelBefore.top}px`,
                                '--cs-panel-width': `${panelBefore.width}px`,
                                '--cs-panel-height': `${panelBefore.height}px`
                            };
                            for (const [name, value] of Object.entries(properties)) right.style.setProperty(name, value);
                            right.setAttribute('data-cs-panel-exit', '');
                            const cleanup = () => {
                                if (panelExitCleanup.get(right) !== cleanup) return;
                                right.removeAttribute('data-cs-panel-exit');
                                for (const name of Object.keys(properties)) right.style.removeProperty(name);
                                panelExitCleanup.delete(right);
                            };
                            panelExitCleanup.set(right, cleanup);
                            animation.finished.then(cleanup, cleanup);
                        }
                        // Never interpolate width: one final layout, then a small
                        // compositor slide while Angular retains its own lifecycle.
                        effect.setKeyframes([
                            { width, transform: `translateX(${closing ? 0 : 20}px)`, opacity: closing ? 1 : 0 },
                            { width, transform: `translateX(${closing ? 20 : 0}px)`, opacity: closing ? 0 : 1 }
                        ]);
                    } else {
                        effect.setKeyframes(frames.map(({ computedOffset, ...frame }) => ({ ...frame, easing: 'linear' })));
                    }
                    effect.updateTiming({ duration: MOTION_MS, easing: MOTION_EASE });
                }
            }
            for (const { element, before } of columns) {
                if (!element.isConnected) continue;
                const dx = before.left - element.getBoundingClientRect().left;
                if (Math.abs(dx) > 1) animatePixels(element, [
                    { transform: `translateX(${dx}px)` }, { transform: 'translateX(0)' }
                ]);
            }
        }, true, 3); // Wait only for Angular's deferred native animation player.
    }

    document.addEventListener('click', event => {
        if (!enabled || event.defaultPrevented) return;
        // Background preset configuration and collapsed-panel recovery own their
        // hidden native lifecycle. Do not retime or measure those operations.
        const root = document.documentElement;
        if (root?.hasAttribute('data-g4-initializing') || (!event.isTrusted && root?.hasAttribute('data-g4-keep-collapsed'))) return;
        const button = event.target instanceof Element ? event.target.closest('button') : null;
        if (!button || button.disabled || button.getAttribute('aria-disabled') === 'true') return;
        if (button.matches('ms-agent-activity-steps .natural-trace .steps-header')) {
            smoothThoughtClick(button);
        } else if (/^(?:Open|Collapse) navigation menu$|^(?:Toggle|Close) run settings panel$/.test(button.getAttribute('aria-label') || '')) {
            smoothSidebarClick(button);
        }
    }, true);

    // ==================== 边缘区域滚轮转发（右侧滚动条轨 & 底部输入框两侧留白） ====================
    function canElementScrollY(el, deltaY) {
        if (!el || el === document.body || el === document.documentElement) return false;
        const computed = window.getComputedStyle(el);
        if (!/(auto|scroll|overlay)/.test(computed.overflowY)) return false;
        if (el.scrollHeight <= el.clientHeight + 1) return false;
        if (deltaY < 0) return el.scrollTop > 0;
        if (deltaY > 0) return el.scrollTop + el.clientHeight < el.scrollHeight - 1;
        return true;
    }

    function findTargetChatScroller(event, originEl) {
        const view = originEl.closest('.chat-view-container:not(.zero-state)');
        if (view) {
            return view.querySelector('ms-autoscroll-container');
        }
        const main = originEl.closest('.chunk-editor-main');
        if (!main) return null;
        const scrollers = [...main.querySelectorAll('.chat-view-container:not(.zero-state) ms-autoscroll-container')];
        if (scrollers.length === 1) return scrollers[0];
        if (scrollers.length > 1) {
            return scrollers.find(el => {
                const rect = el.getBoundingClientRect();
                return event.clientX >= rect.left && event.clientX <= rect.right;
            }) || scrollers[0];
        }
        return null;
    }

    function handleEdgeWheel(event) {
        if (!enabled || event.defaultPrevented || event.ctrlKey || !event.deltaY) return;
        if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
        if (document.documentElement?.hasAttribute('data-cs-home')) return;

        const target = event.target instanceof Element ? event.target : event.target?.parentElement;
        if (!target) return;
        // 避免干扰输入框内多行草稿滚动、设置面板及下拉/弹窗组件
        if (target.closest('ms-prompt-box, textarea, input, select, #claude-studio-settings-panel, .cdk-overlay-container')) return;

        const host = event.currentTarget;
        // 若滚动条轨自身在当前方向上还可滚动（如超长多轮对话列表），优先保留原生滚动
        if (host instanceof Element && canElementScrollY(host, event.deltaY)) return;

        const scroller = findTargetChatScroller(event, host instanceof Element ? host : target);
        if (!scroller || scroller.scrollHeight <= scroller.clientHeight + 1) return;

        let dy = event.deltaY;
        if (event.deltaMode === 1) dy *= 32;
        else if (event.deltaMode === 2) dy *= scroller.clientHeight;

        const before = scroller.scrollTop;
        scroller.scrollTop += dy;
        if (scroller.scrollTop !== before) {
            event.preventDefault();
        }
    }

    function bindScrollEdgeForwarding() {
        const targets = document.querySelectorAll(
            '.chunk-editor-main > footer, .chat-view-container:not(.zero-state) ms-chat-session > ms-items-scrollbar'
        );
        for (const el of targets) {
            if (el.dataset.csWheelBound === '1') continue;
            el.dataset.csWheelBound = '1';
            el.addEventListener('wheel', handleEdgeWheel, { passive: false });
        }
    }

    function createWelcomeStar() {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('viewBox', '0 0 64 64');
        svg.setAttribute('aria-hidden', 'true');
        svg.setAttribute('focusable', 'false');
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        const lengths = [27, 24, 28, 25, 27, 23, 28, 25, 27, 24, 28, 25];
        const offsets = [0, -2, 1, -1, 2, -2, 1, 0, -2, 2, -1, 1];
        const points = [];
        for (let ray = 0; ray < lengths.length; ray++) {
            const angle = (-99 + ray * 30 + offsets[ray]) * Math.PI / 180;
            const innerAngle = angle + 15 * Math.PI / 180;
            const radius = lengths[ray];
            for (const edge of [-3.6, 3.6]) {
                const tipAngle = angle + edge * Math.PI / 180;
                points.push([32 + Math.cos(tipAngle) * radius, 32 + Math.sin(tipAngle) * radius]);
            }
            points.push([32 + Math.cos(innerAngle) * 9, 32 + Math.sin(innerAngle) * 9]);
        }
        path.setAttribute('d', points.map(([x, y], index) => `${index ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`).join(' ') + ' Z');
        svg.appendChild(path);
        return svg;
    }

    let style;
    let frame;
    function update() {
        const root = document.documentElement;
        if (!root) return;
        ensureNativeMathStylesheet();
        if (!style) {
            style = document.getElementById('claude-studio-theme') || document.createElement('style');
            style.id = 'claude-studio-theme';
            style.textContent = css;
        }
        if (!style.isConnected) {
            (document.head || root).appendChild(style);
        }

        applyThemeClasses();
        createOrUpdateToggleBtn();
        if (style) style.disabled = !enabled;

        if (!enabled) {
            root.removeAttribute('data-cs-home');
            document.getElementById('claude-studio-welcome')?.remove();
            document.getElementById('claude-studio-starters')?.remove();
            document.getElementById('claude-studio-model')?.remove();
            document.getElementById('claude-studio-settings-panel')?.remove();
            document.getElementById('claude-studio-settings-drawer')?.remove();
            document.getElementById('claude-studio-settings-mask')?.remove();
            document.getElementById('claude-studio-speed-badge')?.remove();
            return;
        }

        // 精准判断零状态首页（Zero-State）
        const empty = document.querySelector('.chat-view-container.zero-state .empty-state[data-kind="chat"]') ||
                      document.querySelector('.chat-view-container.zero-state') ||
                      document.querySelector('ms-zero-state') ||
                      document.querySelector('.empty-state[data-kind="chat"]');

        root.toggleAttribute('data-cs-home', enabled && !!empty);

        const container = empty?.closest('.chat-container') || document.querySelector('.chat-container');
        if (container && empty && !container.querySelector('#claude-studio-welcome')) {
            const welcome = document.createElement('div');
            welcome.id = 'claude-studio-welcome';
            const sun = document.createElement('span');
            sun.className = 'cs-sun';
            sun.setAttribute('aria-hidden', 'true');
            sun.appendChild(createWelcomeStar());
            const heading = document.createElement('h2');
            heading.textContent = '今天，有什么新想法？';
            welcome.append(sun, heading);
            container.prepend(welcome);
        }

        const prompt = document.querySelector('ms-prompt-box');
        if (prompt) enhanceComposer(prompt);
        bindScrollEdgeForwarding();
    }

    function requestUpdate() {
        if (frame) return;
        frame = requestAnimationFrame(() => { frame = null; update(); });
    }

    // Conversation text/KaTeX and our own UI are not dependencies of the toolbar
    // or composer. Ignore them before inspecting added subtrees.
    const UI_STRUCTURE = 'ms-playground-toolbar, ms-header, ms-navbar-v2, ms-prompt-box, ms-run-settings, ms-chat-session, ms-items-scrollbar, footer, .button-wrapper, .textarea-row, .zero-state, ms-zero-state, .empty-state';
    const CONVERSATION_CONTENT = 'ms-chat-turn, ms-agent-activity-steps, ms-conversation-markdown, ms-text-chunk, ms-cmark-node, ms-katex';
    function needsUiUpdate(records) {
        for (const record of records) {
            const target = record.target instanceof Element ? record.target : record.target.parentElement;
            if (target?.closest(CONVERSATION_CONTENT)) continue;
            if (target?.closest('[id^="claude-studio-"], #claude-theme-toast, [id^="aistudio-g4-"]')) continue;
            if (target?.closest('ms-run-settings')) return true;
            for (const node of [...record.addedNodes, ...record.removedNodes]) {
                if (!(node instanceof Element) || node.matches(CONVERSATION_CONTENT)) continue;
                if (node.matches(UI_STRUCTURE) || node.querySelector(UI_STRUCTURE)) return true;
                if (['claude-studio-theme', 'claude-studio-theme-group', 'claude-studio-model', 'claude-studio-starters'].includes(node.id)) return true;
            }
        }
        return false;
    }
    new MutationObserver(records => {
        if (needsUiUpdate(records)) requestUpdate();
    }).observe(document, { childList: true, subtree: true });
    document.addEventListener('input', event => {
        if (event.target instanceof HTMLTextAreaElement && event.target.matches('ms-prompt-box textarea')) {
            document.documentElement?.toggleAttribute('data-cs-draft', !!event.target.value.trim());
        }
    }, true);
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', requestUpdate, { once: true });
    }
    update();

    // ==================== 全局 API 穿透与控制台助手 ====================
    const apis = {
        openClaudeSettings: openSettingsPanel,
        closeClaudeSettings: () => closeSettingsPanel(true),
        toggleClaudeSettings: toggleSettingsPanel,
        openClaudeSettingsDrawer: openSettingsPanel,
        showClaudeSpeedModal: openSettingsPanel,
        setClaudeThemeSpeed: setAnimSpeed,
        getClaudeThemeSpeed: () => animSpeed,
        setClaudeChatWidth: setChatWidth,
        getClaudeChatWidth: () => chatWidth,
        setClaudeReadingFont: setReadingFont,
        getClaudeReadingFont: () => readingFont,
        setClaudeDefaultTheme: setDefaultTheme,
        getClaudeDefaultTheme: () => configuredDefault
    };

    try {
        Object.assign(window, apis);
        if (typeof unsafeWindow !== 'undefined' && unsafeWindow !== window) {
            Object.assign(unsafeWindow, apis);
        }
    } catch (_) {}

    // 注册油猴原生菜单命令（多通道兜底，安全兼容移动端脚本管理器）
    if (typeof GM_registerMenuCommand === 'function') {
        try {
            GM_registerMenuCommand('⚙️ Claude 偏好设置 (调速 / 宽度 / 启动主题)...', () => {
                openSettingsPanel();
            });
            GM_registerMenuCommand('🌓 快速切换主题 (暖纸 / 暗黑)', () => toggleThemeWithAnimation());
            GM_registerMenuCommand('👁️ 启用/停用 Claude 界面风格', () => {
                enabled = !enabled;
                update();
            });
        } catch (_) {}
    }

    try {
        console.log('%c[Claude Studio Theme]%c 脚本已就绪！\n• 轻点 / 左键点击右上角图标：切换主题（View Transition 扩散动画）\n• 手机端长按 / 桌面右键 / Alt+点击：唤起独立设置面板\n• 键盘快捷键 Alt+C：快速切换面板开合\n• F12 控制台输入 openClaudeSettings()：随时直接打开面板', 'color: #bf6243; font-weight: bold;', 'color: inherit;');
    } catch (_) {}
})();
