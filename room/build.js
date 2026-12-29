// Bundles three.js, the penguin and the room into one plain script: node room/build.js
const fs = require('node:fs'), path = require('node:path'), root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const pairs = (s, flip) => s.split(',').map((x) => x.trim()).filter(Boolean).map((x) => { const [a, b = a] = x.split(/\s+as\s+/); return flip ? `${b}: ${a}` : `${a}: ${b}`; }).join(', ');
let core = read('node_modules/three/build/three.core.js').replace(/export\s*\{([^}]*)\}\s*;?\s*$/, (_, l) => `return { ${pairs(l, true)} };`);
let gl = read('node_modules/three/build/three.module.js').replace(/import\s*\{([^}]*)\}\s*from\s*['"]\.\/three\.core\.js['"];?/g, (_, l) => `const { ${pairs(l)} } = CORE;`).replace(/export\s*\{[^}]*\}\s*from\s*['"]\.\/three\.core\.js['"];?/g, '').replace(/export\s*\{([^}]*)\}\s*;?\s*$/, (_, l) => `return { ${pairs(l, true)} };`);
for (const [n, s] of [['core', core], ['module', gl]]) if (/^\s*(import|export)\s/m.test(s)) throw new Error('three.js layout changed: ' + n);
const out = `/* three.js, Copyright 2010-2026 three.js authors, MIT License */\n(() => {\nconst CORE = (() => {\n${core}\n})();\nconst THREE = { ...CORE, ...(() => {\n${gl}\n})() };\nconst Penguin = (() => {\n${read('src/ui/penguin.js').replace('export class', 'return class')}\n})();\n${read('room/things.js')}\n${read('room/room.js')}\n})();\n`;
fs.writeFileSync(path.join(root, 'wallpaper/room.js'), out); console.log('wallpaper/room.js', (out.length / 1e6).toFixed(1) + ' MB');
