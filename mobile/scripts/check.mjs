import assert from 'node:assert/strict';
import vm from 'node:vm';
import { access, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const source=(await readFile(resolve(root,'src/native-shell.js'),'utf8')).replace(/^import .*;\n/gm,'').replace('export async function','async function');
const listeners={},events={},opened=[];
const controls=Object.fromEntries(['pushSettings','pushStatus','pushEnable','pushDisable','pushTest','pushServerSetup'].map(id=>[id,{}]));
let backs=0,minimized=0;
const document={readyState:'loading',addEventListener:(name,fn)=>{events[name]=fn;},getElementById:id=>controls[id],querySelectorAll:()=>[],createElement:()=>({setAttribute(){}}),body:{prepend(){}}};
class Transfer{constructor(){this.files=[];this.items={add:file=>this.files.push(file),get length(){return 0;}};}}
const ctx=vm.createContext({window:{addEventListener(){}},document,Capacitor:{isNativePlatform:()=>true},App:{addListener:async(name,fn)=>{listeners[name]=fn;},minimizeApp:()=>minimized++},Browser:{open:async({url})=>opened.push(url)},Camera:{},MediaTypeSelection:{Photo:0},createClient(){},history:{state:{cheonglaView:{index:2}},back:()=>backs++},location:{origin:'https://localhost',href:'https://localhost/'},navigator:{onLine:true},MutationObserver:class{observe(){}},URL,DataTransfer:Transfer,File,Blob,Event,alert(){},fetch:async()=>({ok:true,blob:async()=>new Blob(['photo'],{type:'image/jpeg'})})});
vm.runInContext(source,ctx);assert.equal(typeof events.DOMContentLoaded,'function');await ctx.startNativeShell();
listeners.backButton();assert.equal(backs,1);ctx.history.state.cheonglaView.index=0;listeners.backButton();assert.equal(minimized,1);
let prevented=0;
events.click({target:{closest:()=>({href:'https://www.instagram.com/cheongla_edu/'})},preventDefault:()=>prevented++});
events.click({target:{closest:()=>({href:'javascript:alert(1)'})},preventDefault:()=>prevented++});
events.click({target:{closest:()=>({href:'https://localhost/'})},preventDefault:()=>prevented++});
assert.equal(prevented,1);assert.equal(opened.length,1);
ctx.window.CheonglaNative.renderPushPending();assert.equal(controls.pushSettings.hidden,false);assert.equal(controls.pushEnable.hidden,true);assert.equal(controls.pushServerSetup.disabled,true);
const input={isConnected:true,disabled:false,dispatchEvent(){}};
await ctx.photosToInput(input,Array.from({length:5},()=>({webPath:'https://localhost/photo',metadata:{format:'jpeg'}})));assert.equal(input.files.length,3);
const removed={isConnected:true,disabled:false,dispatchEvent(){throw Error('Removed input must not change');}};
ctx.fetch=async()=>{removed.isConnected=false;return {ok:true,blob:async()=>new Blob(['photo'])};};await ctx.photosToInput(removed,[{webPath:'https://localhost/photo'}]);assert.equal(removed.files,undefined);
const html=await readFile(resolve(root,'www/index.html'),'utf8');
assert(html.indexOf('native-runtime.js')<html.indexOf('config.js'));
assert(html.includes('window.CheonglaNative?.active'));
assert(!JSON.parse(await readFile(resolve(root,'capacitor.config.json'),'utf8')).server.url);
for(const match of html.matchAll(/<script>([\s\S]*?)<\/script>/g))new vm.Script(match[1]);
for(const [,path] of html.matchAll(/<(?:script|link)\s+[^>]*?\b(?:src|href)="([\w./-]+\.(?:js|css|webmanifest|png))(?:\?[^"\n]*)?"/g)){
  await access(resolve(root,'www',path));
}
console.log('네이티브 뒤로 가기·외부 링크·잘못된 푸시 연결 차단·사진 개수/제거된 입력 보호·배포 스크립트 검증 통과');
