const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');

// Exercise the shipped guard without running model selection or page timers.
const source = readFileSync(new URL('../aistudio-argon-defaults.user.js', `file://${__filename}`), 'utf8');
const guard = source.slice(source.indexOf('    const closeButton ='), source.indexOf('    const NON_MODEL_BTN_RE'));
function page() {
    let open = true;
    let clicks = 0;
    let clickListener;
    const attrs = new Set();
    class Element {
        constructor(label, id = '') { this.label = label; this.id = id; }
        closest() { return this; }
        getAttribute() { return this.label; }
    }
    const context = vm.createContext({
        Element,
        settings: { autoCollapse: true },
        maskWanted: false,
        onPromptPage: () => true,
        find: () => open ? { click() { open = false; clicks++; } } : null,
        document: {
            documentElement: {
                toggleAttribute(name, value) { value ? attrs.add(name) : attrs.delete(name); },
                removeAttribute(name) { attrs.delete(name); }
            },
            addEventListener(type, listener) { if (type === 'click') clickListener = listener; }
        }
    });
    vm.runInContext(guard, context);
    return {
        run: code => vm.runInContext(code, context),
        reopen: () => { open = true; },
        get open() { return open; },
        get clicks() { return clicks; },
        get hidden() { return attrs.has('data-g4-keep-collapsed'); },
        click(label, trusted = true, id = '') {
            clickListener({ isTrusted: trusted, target: new Element(label, id) });
        }
    };
}

test('does not guard startup or failed configuration', () => {
    const p = page(); p.run('reconcilePanelIntent()');
    assert.equal(p.open, true); assert.equal(p.hidden, false);
});
test('successful collapse prevents repeated unsolicited reopens', () => {
    const p = page(); p.run('keepPanelCollapsed = true; reconcilePanelIntent()');
    assert.equal(p.open, false); assert.equal(p.hidden, true);
    p.reopen(); p.run('reconcilePanelIntent()'); assert.equal(p.open, false);
    assert.equal(p.clicks, 2);
});
test('native manual open releases concealment and survives later checks', () => {
    const p = page(); p.run('keepPanelCollapsed = true; reconcilePanelIntent()');
    p.click('Toggle run settings panel'); p.reopen(); p.run('reconcilePanelIntent()');
    assert.equal(p.open, true); assert.equal(p.hidden, false);
});
test('manual close rearms guard', () => {
    const p = page(); p.click('Close run settings panel');
    p.run('reconcilePanelIntent()'); p.reopen(); p.run('reconcilePanelIntent()');
    assert.equal(p.open, false); assert.equal(p.hidden, true);
});
test('synthetic clicks do not override user intent', () => {
    const p = page(); p.run('keepPanelCollapsed = true; reconcilePanelIntent()');
    p.click('Toggle run settings panel', false); p.reopen(); p.run('reconcilePanelIntent()');
    assert.equal(p.open, false);
});
test('theme model picker can open the native panel on behalf of the user', () => {
    const p = page(); p.run('keepPanelCollapsed = true; reconcilePanelIntent()');
    p.click(null, true, 'claude-studio-model'); p.reopen(); p.run('reconcilePanelIntent()');
    assert.equal(p.open, true); assert.equal(p.hidden, false);
});
test('disabling autoCollapse releases guard without opening the panel itself', () => {
    const p = page(); p.run('keepPanelCollapsed = true; reconcilePanelIntent()');
    p.run('settings.autoCollapse = false; reconcilePanelIntent()');
    assert.equal(p.open, false); assert.equal(p.hidden, false);
    p.reopen(); p.run('reconcilePanelIntent()'); assert.equal(p.open, true);
});
test('configuration owns the panel while its startup mask is active', () => {
    const p = page(); p.run('keepPanelCollapsed = true; maskWanted = true; reconcilePanelIntent()');
    assert.equal(p.open, true); assert.equal(p.hidden, false);
});
test('guard is inactive outside prompt routes', () => {
    const p = page(); p.run('keepPanelCollapsed = true; onPromptPage = () => false; reconcilePanelIntent()');
    assert.equal(p.open, true); assert.equal(p.hidden, false);
});
