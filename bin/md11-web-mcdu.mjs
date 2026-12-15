#!/usr/bin/env node
// md11-web-mcdu: the bridge between MSFS and the web MCDU for the TFDi MD-11. Serves the page itself too, for
// this computer or a tablet/phone on the same network.
import { readFile } from 'node:fs/promises';
import { USAGE, parseArgs, startBridge, timestamped as log } from '../src/cli.mjs';

const { opt, help, error } = parseArgs(process.argv.slice(2));
if (help) { console.log(USAGE); process.exit(0); }
if (error) { console.error(`md11-web-mcdu: ${error}\n${USAGE}`); process.exit(2); }

const webDir = new URL('../web/', import.meta.url);
let bridge;
try {
    bridge = await startBridge(opt, { readWebFile: name => readFile(new URL(name, webDir)), log });
} catch (e) {
    console.error(`md11-web-mcdu: ${e.message}`);
    process.exit(1);
}
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { bridge.mdns?.stop(); bridge.link.stop(); bridge.server.close(); process.exit(0); });
