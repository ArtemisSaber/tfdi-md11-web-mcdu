// Where to reach SimConnect. Windows lets node-simconnect find the sim itself; under Linux/Proton the sim
// listens on the static IPv4 port in its SimConnect.xml, inside the game's Proton prefix.
// Functions take an optional ctx = { platform, env, home } so tests can exercise every platform.
import { readFileSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

const here = () => ({ platform: process.platform, env: process.env, home: homedir() });
const pathFor = platform => (platform === 'win32' ? path.win32 : path.posix);
const STEAM_APP_ID = '2537590';                              // Microsoft Flight Simulator 2024 on Steam
const STORE_PACKAGE = 'Microsoft.Limitless_8wekyb3d8bbwe';   // ... from the Microsoft Store / Xbox app

// Linux: every Steam library (libraryfolders.vdf); Proton keeps the game's prefix in the library that holds it.
export function steamLibraries(ctx = here()) {
    const p = pathFor(ctx.platform);
    const roots = [
        p.join(ctx.home, '.steam', 'steam'),
        p.join(ctx.home, '.local', 'share', 'Steam'),
        p.join(ctx.home, '.var', 'app', 'com.valvesoftware.Steam', '.local', 'share', 'Steam'),   // Flatpak
    ];
    const libs = [];
    const add = dir => {
        let real;
        try { real = realpathSync(dir); } catch { return; }   // doesn't exist
        if (!libs.includes(real)) libs.push(real);
    };
    for (const root of roots) {
        let vdf;
        try { vdf = readFileSync(p.join(root, 'steamapps', 'libraryfolders.vdf'), 'utf8'); } catch { continue; }
        add(root);
        for (const m of vdf.matchAll(/"path"\s+"([^"]+)"/g)) add(m[1]);
    }
    return libs;
}

// Folders where the sim keeps SimConnect.xml, most likely first.
export function simDataDirs(ctx = here()) {
    const p = pathFor(ctx.platform), env = ctx.env;
    if (env.MSFS_DATA_DIR) return [env.MSFS_DATA_DIR];
    if (ctx.platform === 'win32') {
        const appData = env.APPDATA || p.join(ctx.home, 'AppData', 'Roaming');
        const local = env.LOCALAPPDATA || p.join(ctx.home, 'AppData', 'Local');
        return [p.join(appData, 'Microsoft Flight Simulator 2024'), p.join(local, 'Packages', STORE_PACKAGE, 'LocalState')];
    }
    if (ctx.platform === 'darwin') return [];
    return steamLibraries(ctx).map(lib => p.join(lib, 'steamapps', 'compatdata', STEAM_APP_ID, 'pfx', 'drive_c',
        'users', 'steamuser', 'AppData', 'Roaming', 'Microsoft Flight Simulator 2024'));
}

// The sim's static IPv4 SimConnect port from its SimConnect.xml (Port 0 means dynamic, not usable).
export function staticIpv4Port(xml) {
    for (const m of xml.matchAll(/<SimConnect\.Comm>([\s\S]*?)<\/SimConnect\.Comm>/g)) {
        const field = n => (m[1].match(new RegExp(`<${n}>\\s*([^<]*?)\\s*</${n}>`, 'i')) || [])[1];
        if ((field('Protocol') || '').toUpperCase() !== 'IPV4') continue;
        const port = Number(field('Port'));
        if (port > 0) return port;
    }
    return null;
}

/**
 * { host, port }, or null to let node-simconnect find the sim itself (SimConnect.cfg, the named pipe, the registry).
 *   1. an explicit "host:port", 2. MSFS_SIMCONNECT=host:port, 3. Windows: auto, 4. a SimConnect.cfg in the home
 *   directory: auto, 5. Linux: the static IPv4 port in the sim's SimConnect.xml, 6. 127.0.0.1:500.
 */
export function simConnectAddress(spec, ctx = here()) {
    const parse = s => {
        const m = String(s).match(/^\[?([^\]]*?)\]?(?::(\d+))?$/);
        return { host: m[1] || '127.0.0.1', port: Number(m[2]) || 500 };
    };
    if (spec) return parse(spec);
    if (ctx.env.MSFS_SIMCONNECT) return parse(ctx.env.MSFS_SIMCONNECT);
    if (ctx.platform === 'win32') return null;
    try { readFileSync(pathFor(ctx.platform).join(ctx.home, 'SimConnect.cfg')); return null; } catch { /* none */ }
    for (const dir of simDataDirs(ctx)) {
        let xml;
        try { xml = readFileSync(pathFor(ctx.platform).join(dir, 'SimConnect.xml'), 'latin1'); } catch { continue; }
        const p = staticIpv4Port(xml);
        if (p) return { host: '127.0.0.1', port: p };
    }
    return { host: '127.0.0.1', port: 500 };
}
