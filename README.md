# MD-11 web MCDU

A remote MCDU for the TFDi Design MD-11 in Microsoft Flight Simulator 2024. Open it in any browser, on the sim PC or on a tablet or phone on the same network. It shows the captain's, centre or first officer's MCDU live, and pressing its keys presses them in the cockpit.

It has two parts:

- **The page:** hosted at **https://artemissaber.github.io/tfdi-md11-web-mcdu/**. The bridge also serves the same page itself. Its **Setup** link (`web/setup.html`) explains how to install the bridge and connect.
- **The bridge:** a small program on the sim PC that talks to MSFS over SimConnect. A web page can't reach the sim on its own. Nothing is installed in the sim or the aircraft.

Unofficial and free; not made by or affiliated with TFDi Design.

## Quick start (Windows)

1. Download `md11-web-mcdu.exe` from the [latest release](https://github.com/ArtemisSaber/tfdi-md11-web-mcdu/releases/latest) and double-click it. It needs nothing else installed. Leave its window open while you fly.
2. If Windows asks whether to let it use the network, allow **private networks**. Tablets and phones connect that way.
3. Open the page and connect it to the address the bridge window shows. You can open either copy:
   - **The bridge's own page:** `http://md11-mcdu.local:8311/` from a tablet or phone, `http://localhost:8311/` on the sim PC. This works in every browser. The bridge answers to the name `md11-mcdu.local` itself (mDNS), like FlyByWire's `simbridge.local`. Where `.local` names don't work (some Android devices), use the network address the bridge shows, for example `http://192.168.1.20:8311/`.
   - **The hosted page:** https://artemissaber.github.io/tfdi-md11-web-mcdu/. Tap the status at the top to enter the address, for example `localhost:8311` on the sim PC, or `md11-mcdu.local:8311` from a tablet.

   The hosted page can't always reach the bridge:
   - **On the sim PC:** it reaches `localhost` in every browser.
   - **Chrome and Edge on another device:** the browser asks to allow access to devices on your local network. Allow it.
   - **Safari (iPad, iPhone) and Firefox on another device:** they block a secure web page from talking to a plain-HTTP device at home ("mixed content"). The hosted page knows this. It says so on the screen and offers a button that opens the bridge's own page, which is the same MCDU. `localhost` on the sim PC works in every browser.

   The connect panel links to the bridge's own page when it can't connect. `?bridge=192.168.1.20:8311` in the hosted page's address connects straight away.

The bridge can start before the sim. It waits for the sim and for an MD-11, and reconnects across flights and sim restarts.

## Run it with Node.js (Linux, macOS, Windows)

Needs Node.js 20 or newer.

```sh
npm ci
node bin/md11-web-mcdu.mjs          # or ./install.sh, then: md11-web-mcdu
```

Then open `http://localhost:8311/`, or the hosted page connected to `localhost:8311`. On a tablet, use one of the network addresses the bridge prints, for example `http://192.168.1.20:8311/`. In iOS/iPadOS Safari, *Add to Home Screen* opens it full screen without the browser bar.

| Option | |
|---|---|
| `--port N` | web port (default 8311) |
| `--listen ADDR` | `0.0.0.0` (default) answers the whole network; `127.0.0.1` only this computer |
| `--name NAME` | the name devices on the network can use: `http://NAME.local:8311/` (default `md11-mcdu`). The bridge answers mDNS lookups for it on UDP port 5353; nothing else needs setting up |
| `--no-name` | don't answer to a `.local` name |
| `--sim HOST:PORT` | SimConnect address. By default it's found automatically: under Linux/Proton, the static IPv4 port in the sim's `SimConnect.xml`; under Windows, the sim's named pipe. `MSFS_SIMCONNECT=host:port` works too |
| `--allow-host NAME` | also answer to this host name (IP addresses, `localhost` and this computer's name always work) |
| `--allow-origin URL` | only let web pages from URL's site, and the bridge's own page, use this bridge. Repeat it for more sites. By default a copy of the page hosted anywhere can use it |

`./install.sh --service` adds a systemd user service, so the server runs all the time.

### Firewall

A tablet needs the port open on the sim PC. With UFW, allow your home network only:

```sh
sudo ufw allow from 192.168.1.0/24 to any port 8311 proto tcp
```

The `md11-mcdu.local` name uses mDNS (UDP port 5353, to 224.0.0.251). UFW's standard rules already let that in. On Windows, allowing the bridge on private networks covers both.

## Using it

- **CAPT / CTR / F/O** at the top picks the MCDU. Keys go to the one shown.
- **Layout:** *MCDU* is the real panel's shape. *Side by side* puts the keys next to the screen for a landscape tablet or a second monitor. *Screen only* shows the display and line select keys. *Auto* picks MCDU or side by side to fit the window.
- **BRT knob:** tap it, or scroll on it, to dim this page's screen. It doesn't change the cockpit.
- **Lamps:** DSPY, FAIL, MSG and OFST light as in the cockpit.
- **Full screen (⛶):** the MCDU fills the whole screen and the top bar slides away. The tab at the top edge brings the bar back for a few seconds. Safari on iPhone can't show pages full screen, so there the button explains *Add to Home Screen*; opened from its icon, the MCDU runs without the browser bars and also hides the bar behind the tab.
- **Settings (⚙):** the settings page (`web/settings.html`) picks the screen font, *raster* (dot matrix) or *vector* (smooth strokes), with a live preview of each, the screen effect, *CRT* or *flat*, and the panel, *3D* or *flat*. It also sets the brightness, the layout, the MCDU to open with and the bridge address, and can test the connection. Settings are kept in the browser, and an MCDU open in another tab follows changes at once.

Keyboard, with the page focused:

| Keys | MCDU |
|---|---|
| A–Z, 0–9, `/` `.` `-` `+`, Space | the same keys (Space is SP) |
| Backspace, Delete | CLR |
| F1–F6, F7–F12 | line select keys 1L–6L, 1R–6R |
| ↑ ↓, Page Up | the ↑ and ↓ keys |
| Page Down | NEXT PAGE |
| Home | MENU |

## How it works

- **Screen:** the MD-11 publishes its three MCDU screens in the SimConnect client data area `MD11MCDU`. Each MCDU has one 1012-byte block, in the order L, C, R. A block holds 4 lamp bools (DSPY, FAIL, MSG, OFST), then 14 × 24 cells of `{ uint16 UTF-16 character, uint8 large font }`. The data has no colour; the cockpit screen is all green too. The server asks for the area every visual frame, but only when it has changed (`ON_SET` never delivers). It also reads it once every 10 s to notice when the MD-11 goes away.
- **Look:** the page is its own drawing of the real unit, made in CSS: a slate-grey face with quarter-turn fasteners, black keys with white legends, an ivory BRT knob. The screen is a canvas, drawn in one of two fonts made for this project (`web/crt.js`), with the same characters:
  - **Raster (the default):** a 7 × 9 dot-matrix font. The dots are bold like a CRT raster, snapped to whole screen pixels and drawn with a phosphor glow, so the screen looks the same on every device.
  - **Vector:** a stroke font, drawn as glowing lines with round ends.

  Both fonts slash the zero. Characters a font lacks fall back to the browser's monospace font.

  With the CRT effect (the default), a WebGL shader then shows the characters as a tube would:
  - **Curvature:** a gently curved raster with a soft, rounded edge. The sides bow more than the top and bottom, so the rows stay level with the line select keys.
  - **Scan lines:** they bend with the curve and fill in where the beam is bright.
  - **Glow:** phosphor bloom around the characters.
  - **Lower contrast:** a dark green black level instead of pure black, and a vignette.

  Without WebGL, or with the *flat* setting, the characters are drawn straight onto black. The annunciators show only when lit, in amber.
- **3D panel (the default):** `web/panel3d.js` draws the hardware with WebGL ([three.js](https://threejs.org), MIT license) on a canvas under the page: the face, the keys with their dished tops, the knurled BRT knob, the fasteners, the annunciator plates and screws. A flood light above the unit casts soft shadows, and the glossy parts reflect a dim cockpit. Each part is built from the size and position of the page element above it, which stays what you touch and keeps the printed legends, the screen and the lamps.
  - **The view:** as from the pilot's seat, a little from below the unit's top edge. An oblique projection shows each raised part shifted up by its height, so you see the front of every key and a pressed key sinks. The face itself stays exactly where the page has it, so touch lines up.
  - **Loading:** three.js loads only when the 3D panel is on. Without WebGL, or with the *flat* setting, the CSS drawing shows.
  - **The three.js file:** `web/three.min.js` holds only the parts `panel3d.js` imports, minified, with three.js's license on top. `npm run vendor` rebuilds it after its imports change; a test checks that it's up to date.
- **Keys:** the server writes the key's event ID to `L:CEVENT`, as the cockpit buttons do: `BUTTON_DOWN`, then `BUTTON_UP` = DOWN + 1. Before each write, it waits until the aircraft has consumed the previous event. The IDs are the ones in the aircraft's cockpit behaviour files. `test/cockpit.test.mjs` checks all 207 against an installed MD-11. Captain: LSK 1L = 81925 … CLR = 82063. First officer: captain + 142. Centre: its own range, A = 69905 … LSK 6R = 70041.
- **Browser link:**
  - **Screens:** they reach the browser as Server-Sent Events (`GET /api/events`). The page reads them with `fetch`, so a request can say it's going to the local network (Chrome's `targetAddressSpace`).
  - **Keys:** each press is a JSON POST to `/api/press`, sent one request at a time so they stay in order.
  - **State:** `GET /api/state` returns everything as one JSON object.
  - **Which bridge:** a page served by a bridge uses that bridge. The hosted page uses the address from `?bridge=` or from its connect panel, kept in the browser.
- **The page is static:** `web/` is plain files with no build step (`web/three.min.js` is built once and kept in the repository). The Pages workflow publishes it on every push to `main` that changes it.
- **Windows .exe:** `npm run exe` builds `dist/md11-web-mcdu.exe`, a Node.js single-executable application with the page's files inside. It works on Linux or macOS as well. The Release workflow builds it for each `v*` tag and attaches it to the GitHub release.

Key presses go out one after another, about 150 ms each, so fast typing queues up for a moment. Other SimConnect tools that write `L:CEVENT` share it with this server.

## Security

Anyone who can reach the port can read and press the MCDUs. Keep it on a home network, and use `--listen 127.0.0.1` if only this computer needs it.

- **Websites:** the bridge's API answers its own page and, through CORS, a copy of the page hosted on any website, so anyone can host `web/`.
  - **The risk:** in theory, a website you visit while the bridge runs could also read the MCDUs and press their keys. That's all the bridge can do: it reaches no files and runs no commands, so the worst case is a prank that scrambles your FMC entries.
  - **Browser checks:** Chrome and Edge ask first, before a website may reach devices on your network.
  - **Locking it down:** `--allow-origin` limits the bridge to the sites you name, refusing everyone else, preflight included.
- **Host names:** the bridge answers only to IP addresses, `localhost` and this computer's name. A web page therefore can't reach it through its own domain (DNS rebinding).

## Tests

```sh
npm test
```

These run offline. The cockpit ID check runs only when an MD-11 is installed on this computer.
