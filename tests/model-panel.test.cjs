const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const source = readFileSync(new URL('../aistudio-argon-defaults.user.js', `file://${__filename}`), 'utf8');
const readback = source.slice(source.indexOf('    function readSettings('), source.indexOf('    function findCarousel('));
const flow = source.slice(source.indexOf('    async function setModel('), source.indexOf('    async function setThinkingLevel('));
function page({ closesPanel = true, selected = true, alreadySelected = false } = {}) {
    let panelOpen = true, carouselOpen = false, targetSelected = alreadySelected, reopens = 0, choices = 0;
    const button = { click() { carouselOpen = true; } };
    const option = { scrollIntoView() {}, click() { choices++; targetSelected = selected; panelOpen = !closesPanel; carouselOpen = false; } };
    const context = vm.createContext({
        modelButton: () => panelOpen ? button : null,
        isTargetModel: () => panelOpen && targetSelected,
        isPanelOpen: () => panelOpen,
        find: () => ({ click() { reopens++; panelOpen = true; } }),
        openPanel: async () => { reopens++; panelOpen = true; },
        findCarousel: () => carouselOpen ? {} : null,
        findModelCard: () => carouselOpen ? option : null,
        sleep: async () => {}, check: () => {},
        waitFor: async (test, token, label) => { const value = test(); if (!value) throw new Error(label); return value; }
    });
    vm.runInContext(readback + flow, context);
    return { run: () => vm.runInContext('setModel({name:"Gemini 4 Argon",id:"gemini-4-argon"}, 1)', context), get reopens() { return reopens; }, get choices() { return choices; } };
}
test('responsive model selection reopens settings before readback', async () => {
    const p = page(); await p.run(); assert.equal(p.reopens, 1); assert.equal(p.choices, 1);
});
test('desktop selection does not toggle an already-open panel', async () => {
    const p = page({ closesPanel: false }); await p.run(); assert.equal(p.reopens, 0);
});
test('a closed model picker is not mistaken for confirmed selection', async () => {
    const p = page({ selected: false }); await assert.rejects(p.run(), /未实际选中/);
});
test('the existing target model keeps its original no-op path', async () => {
    const p = page({ alreadySelected: true }); await p.run(); assert.equal(p.choices, 0); assert.equal(p.reopens, 0);
});

test('readback reopens a panel disposed during hydration', () => {
    let panelOpen = false, read = 0, opens = 0;
    const context = vm.createContext({isPanelOpen:()=>panelOpen, find:()=>({click(){panelOpen=true;opens++;}}), read:()=>{read++;return 'High';}});
    vm.runInContext(readback, context);
    assert.equal(vm.runInContext('readSettings(read)',context),false);
    assert.equal(read,0);assert.equal(opens,1);
    assert.equal(vm.runInContext('readSettings(read)',context),'High');
    assert.equal(read,1);assert.equal(opens,1);
});
test('readback leaves an already-open panel alone', () => {
    const context = vm.createContext({isPanelOpen:()=>true, find:()=>{throw new Error('unnecessary toggle');}});
    vm.runInContext(readback,context);assert.equal(vm.runInContext('readSettings(()=>42)',context),42);
});
