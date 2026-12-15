// The bridge program: connects to the sim, serves the web MCDU and its API. Shared by bin/md11-web-mcdu.mjs
// (Node.js) and exe/main.mjs (the Windows .exe).
import { networkInterfaces } from 'node:os';
import pkg from '../package.json' with { type: 'json' };
import { McduLink } from './mcdu-link.mjs';
import { createMcduServer, originOf } from './server.mjs';
import { simConnectAddress } from './sim-address.mjs';

// The hosted copy of the page (GitHub Pages). Copies hosted anywhere may use the bridge, unless --allow-origin.
export const HOSTED_PAGE = pkg.homepage;

export const USAGE = `usage: md11-web-mcdu [--port N] [--listen ADDR] [--sim HOST:PORT] [--allow-host NAME]... [--allow-origin URL]...
  --port N            port (default 8311)
  --listen ADDR       address to listen on (default 0.0.0.0: reachable from other devices on the network;
                      127.0.0.1 keeps it to this computer)
  --sim HOST:PORT     SimConnect address (default: found automatically; or MSFS_SIMCONNECT=host:port)
  --allow-host NAME   also answer to this host name (IP addresses, localhost and this computer's name always work)
  --allow-origin URL  only let web pages from URL's site (and the bridge's own page) use this bridge; repeat it
                      for more. By default a copy of the page hosted anywhere can, such as
                      ${HOSTED_PAGE}`;

export function parseArgs(argv) {
    const opt = { port: 8311, listen: '0.0.0.0', sim: undefined, allowHosts: [], allowOrigins: [] };
    const args = [...argv];
    while (args.length) {
        const a = args.shift();
        if (a === '-h' || a === '--help') return { help: true };
        const v = args.shift();
        if (v === undefined) return { error: `${a} needs a value` };
        if (a === '--port') opt.port = Number(v);
        else if (a === '--listen') opt.listen = v;
        else if (a === '--sim') opt.sim = v;
        else if (a === '--allow-host') opt.allowHosts.push(v);
        else if (a === '--allow-origin') {
            if (!originOf(v)) return { error: `--allow-origin: not a URL: ${v}` };
            opt.allowOrigins.push(v);
        } else return { error: `unknown option ${a}` };
    }
    if (!Number.isInteger(opt.port) || opt.port < 1 || opt.port > 65535) return { error: 'bad --port' };
    return { opt };
}

// Start the bridge. Resolves with { server, link, urls } once it listens; rejects if it can't.
export function startBridge(opt, { readWebFile, log }) {
    const address = simConnectAddress(opt.sim);
    const link = new McduLink({ address, log });
    const server = createMcduServer({
        link, readWebFile, allowHosts: opt.allowHosts, allowOrigins: opt.allowOrigins, log,
    });
    return new Promise((resolve, reject) => {
        server.once('error', e => reject(new Error(`can't listen on ${opt.listen}:${opt.port}: ${
            e.code === 'EADDRINUSE' ? 'the port is in use (is the bridge already running?)' : e.message}`)));
        server.listen(opt.port, opt.listen, () => {
            const urls = [`http://localhost:${opt.port}/`];
            if (opt.listen === '0.0.0.0' || opt.listen === '::') {
                for (const list of Object.values(networkInterfaces()))
                    for (const n of list || []) if (n.family === 'IPv4' && !n.internal) urls.push(`http://${n.address}:${opt.port}/`);
            } else if (opt.listen !== '127.0.0.1' && opt.listen !== 'localhost') urls.push(`http://${opt.listen}:${opt.port}/`);
            log(`MD-11 MCDU bridge ${pkg.version}`);
            log(`this page:     ${urls.join('  ')}`);
            log(`hosted page:   ${HOSTED_PAGE}  (connect it to ${urls.length > 1 ? urls.slice(1).map(u => u.slice(7, -1)).join(' or ') : `localhost:${opt.port}`})`);
            if (opt.allowOrigins.length) log(`pages allowed: this bridge's own and ${opt.allowOrigins.map(originOf).join(', ')}`);
            log(`SimConnect:    ${address ? `${address.host}:${address.port}` : 'local sim (auto)'}`);
            link.start();
            resolve({ server, link, urls });
        });
    });
}

export const timestamped = (...a) => console.log(new Date().toTimeString().slice(0, 8), ...a);
