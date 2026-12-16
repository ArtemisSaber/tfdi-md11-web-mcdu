# flightsim.to post

Copy the fields below into the flightsim.to upload form. Screenshots are in `promo/screenshots/`:
`mcdu-3d.png` (use as the cover), `mcdu-wide.png`, `screen-only.png`, `mcdu-flat-vector.png`, `settings.png`.

---

**Title:** MD-11 Web MCDU (remote MCDU for the TFDi MD-11)

**Category:** Tools

**Compatibility:** Microsoft Flight Simulator 2024

**Version:** 0.1.6

**Tags:** MD-11, TFDi, MCDU, FMC, tablet, web, SimConnect, tool

**Short description:**
Use the TFDi MD-11's MCDUs from a browser on your tablet, phone or second monitor. Live screen, working keys, nothing installed in the sim.

---

## Description

**MD-11 Web MCDU** puts the TFDi Design MD-11's MCDU in any web browser. Open it on an iPad, an Android tablet, a phone or a second monitor. It shows the captain's, centre or first officer's MCDU live, and pressing its keys presses them in the cockpit.

No more panning around the virtual cockpit to type a route. Prop a tablet up next to your yoke and fly.

### Features

- **All three MCDUs:** switch between CAPT, CTR and F/O with one tap.
- **Live screen:** the MCDU text and its DSPY, FAIL, MSG and OFST lamps, as in the cockpit.
- **Every key works:** line select keys, function keys, letters, numbers, CLR and the rest.
- **Looks the part:** a 3D panel with raised keys and soft shadows, and a CRT screen with curvature, scan lines and glow. Prefer something lighter? Switch to a flat panel and a smooth vector font.
- **Layouts for every screen:** the real MCDU shape, side by side for a landscape tablet, or screen only.
- **Keyboard support:** type on your PC's keyboard. F1 to F12 are the line select keys.
- **Full screen:** on iPad and iPhone, *Add to Home Screen* opens it without the browser bars.
- **No install in the sim:** nothing goes into your Community folder and the aircraft is left untouched.

### How it works

A small program, the **bridge**, runs on your sim PC. It reads the MCDU screens over SimConnect and serves the web page to any device on your home network. It can start before the sim, and it waits and reconnects across flights and sim restarts.

## Installation

1. Download `md11-web-mcdu.exe` and double-click it. Nothing else is needed. Leave its window open while you fly.
2. If Windows asks whether to let it use the network, allow **private networks**.
3. Open the MCDU:
   - On a tablet or phone: **http://md11-mcdu.local:8311/**
   - On the sim PC: **http://localhost:8311/**
   - If `.local` names don't work on your device (some Android devices), use the network address the bridge window shows, for example `http://192.168.1.20:8311/`.

You can also use the hosted page at https://artemissaber.github.io/tfdi-md11-web-mcdu/ and tap the status at the top to enter the bridge address. In Safari and Firefox on another device, use the bridge's own page instead: those browsers block the hosted page from reaching it.

Linux and macOS users (for example MSFS under Proton) can run the bridge with Node.js 20 or newer. See the GitHub page for details.

## Requirements

- Microsoft Flight Simulator 2024
- TFDi Design MD-11
- Windows for the `.exe`, or Node.js 20+ on any system
- A tablet, phone or browser on the same network as the sim PC

## Security note

Anyone on your network who can reach port 8311 can read and press the MCDUs. Keep it on your home network. Start the bridge with `--listen 127.0.0.1` if only the sim PC needs it.

## Source code and support

Source code, issues and the full readme: https://github.com/ArtemisSaber/tfdi-md11-web-mcdu

---

*This is a free, unofficial add-on. It is not made by, endorsed by or affiliated with TFDi Design.*

## Changelog

**0.1.6**
- First release on flightsim.to.
