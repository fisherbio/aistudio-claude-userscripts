const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const source=readFileSync(new URL('../aistudio-claude-theme.user.js',`file://${__filename}`),'utf8');
const code=source.slice(source.indexOf('    function ensureNativeMathStylesheet('),source.indexOf('    ensureNativeMathStylesheet();'));
function page(path='/prompts/example',existing=[]){
 const links=[...existing],created=[];const host={appendChild:link=>links.push(link)};
 const context=vm.createContext({location:{pathname:path},document:{head:host,documentElement:host,querySelector:selector=>links.find(link=>selector.includes(link.href||link.src)),createElement:tag=>{const node={tag};created.push(node);return node;}}});
 vm.runInContext(code,context);return{run:()=>vm.runInContext('ensureNativeMathStylesheet()',context),links,created,context,host};
}
test('prompt page applies native CSS without executing or preloading JS',()=>{
 const p=page();p.run();assert.deepEqual(p.links.map(l=>[l.tag,l.rel,l.as]),[['link','stylesheet',undefined]]);
 assert.deepEqual(p.links.map(l=>l.href),['https://www.gstatic.com/external_hosted/katex/dist/katex.min.css']);
});
test('structural updates do not duplicate native stylesheets',()=>{const p=page();p.run();p.run();assert.equal(p.created.length,1);});
test('already-loaded native assets are not duplicated',()=>{const p=page('/prompts/example',[{src:'https://www.gstatic.com/external_hosted/katex/dist/katex.min.js'},{href:'https://www.gstatic.com/external_hosted/katex/dist/katex.min.css'}]);p.run();assert.equal(p.created.length,0);});
test('non-prompt routes do not warm math assets',()=>{const p=page('/apps');p.run();assert.equal(p.created.length,0);});
test('a missing document root can be retried once the DOM exists',()=>{const p=page();p.context.document.head=null;p.context.document.documentElement=null;p.run();assert.equal(p.created.length,0);p.context.document.head=p.host;p.run();assert.equal(p.created.length,1);});

test('a previous preload-only link is promoted to a real stylesheet',()=>{
 const link={href:'https://www.gstatic.com/external_hosted/katex/dist/katex.min.css',rel:'preload',as:'style',removeAttribute(name){delete this[name];}};
 const p=page('/prompts/example',[link]);p.run();assert.equal(link.rel,'stylesheet');assert.equal(link.as,undefined);assert.equal(p.created.length,0);
});
