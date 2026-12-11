import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
const root=process.cwd();
const read=(p)=>fs.readFileSync(path.join(root,p),'utf8');
const modules={
 react:read('node_modules/react/cjs/react.production.min.js'),
 scheduler:read('node_modules/scheduler/cjs/scheduler.production.min.js'),
 'react-dom':read('node_modules/react-dom/cjs/react-dom.production.min.js'),
 'react-dom/client':'module.exports = require("react-dom");',
 './style.css':''
};
for(const name of ['main.tsx','mission.ts','config.ts','signal-sync.ts','orbital-core.tsx']){
 const result=ts.transpileModule(read('src/'+name),{fileName:name,reportDiagnostics:true,compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React,esModuleInterop:true}});
 if(result.diagnostics?.some(d=>d.category===ts.DiagnosticCategory.Error))throw Error(result.diagnostics.map(d=>ts.flattenDiagnosticMessageText(d.messageText,' ')).join('\n'));
 modules['./'+name]=result.outputText;
}
const code='(()=>{const process={env:{NODE_ENV:"production"}},modules={'+Object.entries(modules).map(([id,source])=>JSON.stringify(id)+':function(module,exports,require){\n'+source+'\n}').join(',\n')+'};const cache={};function require(id){if(cache[id])return cache[id].exports;if(!modules[id])throw Error("Unknown module "+id);const m=cache[id]={exports:{}};modules[id](m,m.exports,require);return m.exports;}require("./main.tsx");})();';
const css=read('src/style.css');
const html='<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="theme-color" content="#030908"><title>OBSIDIAN OS</title><style>'+css+'</style></head><body><div id="root"></div><script>'+code.replace(/<\/script/gi,'<\\/script')+'</script></body></html>';
fs.mkdirSync('dist',{recursive:true});fs.writeFileSync('dist/index.html',html);
console.log('Standalone dist/index.html:',Buffer.byteLength(html),'bytes');
