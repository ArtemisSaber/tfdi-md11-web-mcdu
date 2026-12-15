// The Windows bridge: Node.js, the bridge and the web page in one file, for people without Node.js
// (`npm run exe` builds dist/md11-web-mcdu.exe). Double-click it, or run it with md11-web-mcdu's options.
import { readFile } from 'node:fs/promises';
import { createInterface } from 'node:readline/promises';
import { getAsset, isSea } from 'node:sea';
import { USAGE, parseArgs, startBridge, timestamped as log } from '../src/cli.mjs';

const EXE = isSea();
process.title = 'MD-11 MCDU bridge';
// In the .exe the page's files are inside it (see scripts/build-exe.mjs).
const readWebFile = EXE
    ? async name => Buffer.from(getAsset(name))
    : name => readFile(new URL(`../web/${name}`, import.meta.url));

// A double-clicked console window closes as soon as the program ends: keep it open to show why.
async function fail(message, code) {
    console.error(`\n${message}`);
    if (EXE && process.stdin.isTTY) {
        const rl = createInterface({ input: process.stdin, output: process.stdout });
        await rl.question('\nPress Enter to close this window.');
        rl.close();
    }
    process.exit(code);
}

// (one function: the .exe runs a CommonJS bundle, which has no top-level await)
async function main() {
    const { opt, help, error } = parseArgs(process.argv.slice(2));
    if (help) { console.log(USAGE.replaceAll('md11-web-mcdu', 'md11-web-mcdu.exe')); process.exit(0); }
    if (error) return fail(`${error}\n${USAGE}`, 2);
    try {
        const { link, server } = await startBridge(opt, { readWebFile, log });
        if (opt.listen !== '127.0.0.1' && opt.listen !== 'localhost')
            log('If Windows asks whether to let this program use the network, allow private networks: tablets and phones connect that way.');
        log('Leave this window open while you fly; close it (or press Ctrl+C) to stop the bridge.');
        for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { link.stop(); server.close(); process.exit(0); });
    } catch (e) {
        await fail(`The bridge could not start: ${e.message}`, 1);
    }
}
main();
