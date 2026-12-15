// Build web/three.min.js: the parts of three.js that web/panel3d.js imports, in one minified file, with three.js's
// license on top. The page loads it as is (no build step to serve the page). Run it after changing panel3d.js's
// imports or three's version: npm run vendor
import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const threeDir = path.join(root, 'node_modules', 'three');
const version = JSON.parse(readFileSync(path.join(threeDir, 'package.json'), 'utf8')).version;
const license = readFileSync(path.join(threeDir, 'LICENSE'), 'utf8').trim();

// the names panel3d.js takes from ./three.min.js
export function threeImports(source) {
    const m = /import\s*\{([^}]*)\}\s*from\s*'\.\/three\.min\.js'/.exec(source);
    if (!m) throw new Error("panel3d.js doesn't import from ./three.min.js");
    return m[1].split(',').map(s => s.trim()).filter(Boolean);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const names = threeImports(readFileSync(path.join(root, 'web', 'panel3d.js'), 'utf8'));
    const out = path.join(root, 'web', 'three.min.js');
    await build({
        stdin: { contents: `export { ${names.join(', ')} } from 'three';`, resolveDir: root, loader: 'js' },
        bundle: true, minify: true, format: 'esm', target: 'es2020', legalComments: 'none', outfile: out,
        banner: { js: `/* three.js r${version.split('.')[1]} (${version}), only the parts web/panel3d.js uses: https://threejs.org\n\n${license}\n*/` },
    });
    console.log(`${path.relative(root, out)}: three ${version}, ${names.length} names, ${(readFileSync(out).length / 1024).toFixed(0)} KiB`);
}
