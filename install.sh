#!/bin/sh
# Install the md11-web-mcdu command into ~/.local/bin (a small launcher that runs this checkout).
#   ./install.sh             the command only; start it with  md11-web-mcdu
#   ./install.sh --service   also a systemd user service that runs it all the time (it waits for the sim)
#   ./install.sh --uninstall
set -eu

REPO=$(cd "$(dirname "$0")" && pwd -P)
BIN="$HOME/.local/bin"
UNIT_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user"
CMD=md11-web-mcdu

if [ "${1:-}" = "--uninstall" ]; then
    if command -v systemctl >/dev/null 2>&1; then
        systemctl --user disable --now $CMD.service 2>/dev/null || true
        rm -f "$UNIT_DIR/$CMD.service"
        systemctl --user daemon-reload 2>/dev/null || true
    fi
    if grep -q 'tfdi-md11-web-mcdu' "$BIN/$CMD" 2>/dev/null; then rm -f "$BIN/$CMD"; fi
    echo "uninstalled"
    exit 0
fi

# node may come from nvm, which isn't on PATH for systemd services
NODE=$(command -v node || ls -d "$HOME"/.nvm/versions/node/*/bin/node 2>/dev/null | sort -V | tail -1)
[ -n "$NODE" ] || { echo "install.sh: node (>= 20) not found" >&2; exit 1; }
[ -d "$REPO/node_modules/node-simconnect" ] || (cd "$REPO" && PATH="$(dirname "$NODE"):$PATH" "$(dirname "$NODE")/npm" ci --no-audit --no-fund)

mkdir -p "$BIN"
cat > "$BIN/$CMD" <<EOS
#!/bin/sh
# installed by tfdi-md11-web-mcdu/install.sh; runs the checkout at $REPO
NODE=\$(command -v node || ls -d "\$HOME"/.nvm/versions/node/*/bin/node 2>/dev/null | sort -V | tail -1)
[ -n "\$NODE" ] || { echo "$CMD: node not found" >&2; exit 1; }
exec "\$NODE" "$REPO/bin/$CMD.mjs" "\$@"
EOS
chmod +x "$BIN/$CMD"
echo "installed $BIN/$CMD"

if [ "${1:-}" = "--service" ]; then
    mkdir -p "$UNIT_DIR"
    cp "$REPO/systemd/$CMD.service" "$UNIT_DIR/"
    systemctl --user daemon-reload
    systemctl --user enable $CMD.service >/dev/null
    systemctl --user restart $CMD.service
    echo "$CMD service enabled and (re)started; log: journalctl --user -u $CMD -f"
fi
