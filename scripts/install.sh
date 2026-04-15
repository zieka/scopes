#!/usr/bin/env bash
#
# Scopes — cinematographer-grade visual scopes for web development
# https://github.com/zieka/scopes
#
# Usage:
#   curl -fsSL https://raw.githubusercontent.com/zieka/scopes/main/scripts/install.sh | bash
#
# What this does:
#   1. Fetches the latest release zip from GitHub
#   2. Extracts it to $SCOPES_INSTALL_DIR (default: ~/.local/share/scopes)
#   3. Prints the exact steps + folder path to paste into chrome://extensions
#
# It cannot actually install the extension into Chrome — that requires
# enabling Developer mode and clicking "Load unpacked" yourself, which
# Chrome does not allow any script to bypass.

set -euo pipefail

REPO="zieka/scopes"
INSTALL_DIR="${SCOPES_INSTALL_DIR:-$HOME/.local/share/scopes}"
API="https://api.github.com/repos/$REPO/releases/latest"

# Tiny color helpers. Disabled if stdout isn't a tty (e.g. logged to file).
if [ -t 1 ]; then
  BOLD=$'\033[1m'; DIM=$'\033[2m'; GREEN=$'\033[32m'; CYAN=$'\033[36m'; RED=$'\033[31m'; RESET=$'\033[0m'
else
  BOLD=""; DIM=""; GREEN=""; CYAN=""; RED=""; RESET=""
fi

err() { printf "%b✗%b %s\n" "$RED" "$RESET" "$1" >&2; }
step() { printf "%b›%b %s\n" "$CYAN" "$RESET" "$1"; }
ok() { printf "%b✓%b %s\n" "$GREEN" "$RESET" "$1"; }

need() {
  if ! command -v "$1" >/dev/null 2>&1; then
    err "required command not found: $1"
    exit 1
  fi
}

need curl
need unzip

printf "\n%bScopes%b — cinematographer-grade visual scopes for the web\n" "$BOLD" "$RESET"
printf "%sInstalling from github.com/%s%s\n\n" "$DIM" "$REPO" "$RESET"

# -- fetch release info ------------------------------------------------------

step "Looking up the latest release..."
RELEASE_JSON=$(curl -fsSL -H "Accept: application/vnd.github+json" "$API" || true)

if [ -z "$RELEASE_JSON" ] || printf '%s' "$RELEASE_JSON" | grep -q '"message": "Not Found"'; then
  err "no published release found at https://github.com/$REPO/releases"
  err "if you're seeing this, the maintainer hasn't cut a release yet — try again soon."
  exit 1
fi

TAG=$(printf '%s' "$RELEASE_JSON" | grep -m1 '"tag_name":' | sed -E 's/.*"tag_name": *"([^"]+)".*/\1/')
ZIP_URL=$(printf '%s' "$RELEASE_JSON" | grep '"browser_download_url":' | grep -E '\-chrome\.zip"' | head -n1 | sed -E 's/.*"browser_download_url": *"([^"]+)".*/\1/')

if [ -z "$TAG" ] || [ -z "$ZIP_URL" ]; then
  err "couldn't find a -chrome.zip asset in the latest release"
  err "go to https://github.com/$REPO/releases to download manually."
  exit 1
fi

printf "  %bfound%b %s\n" "$GREEN" "$RESET" "$TAG"

# -- download ----------------------------------------------------------------

TMP_ZIP=$(mktemp -t scopes-install-XXXXXX.zip)
cleanup() { rm -f "$TMP_ZIP"; }
trap cleanup EXIT

step "Downloading..."
curl -fsSL -o "$TMP_ZIP" "$ZIP_URL"

# -- extract -----------------------------------------------------------------

step "Extracting to $INSTALL_DIR"

# If anything's already there from a previous install, replace it.
if [ -d "$INSTALL_DIR" ]; then
  rm -rf "$INSTALL_DIR"
fi
mkdir -p "$INSTALL_DIR"
unzip -q "$TMP_ZIP" -d "$INSTALL_DIR"

# Sanity check — the unpacked extension must contain a manifest.
if [ ! -f "$INSTALL_DIR/manifest.json" ]; then
  err "the extracted zip doesn't look right — no manifest.json at the top level."
  err "extracted contents of $INSTALL_DIR:"
  ls -la "$INSTALL_DIR" >&2
  exit 1
fi

ok "Scopes $TAG downloaded to $BOLD$INSTALL_DIR$RESET"

# -- print install steps -----------------------------------------------------

cat <<EOF

${BOLD}Next steps${RESET} — Chrome blocks direct install of extensions from outside the Web Store,
so you'll need to load the folder manually (one-time, ~15 seconds):

  1. Open ${BOLD}chrome://extensions${RESET}
     (or ${BOLD}arc://extensions${RESET}, ${BOLD}brave://extensions${RESET}, ${BOLD}edge://extensions${RESET})

  2. Toggle on ${BOLD}Developer mode${RESET} (top-right)

  3. Click ${BOLD}Load unpacked${RESET} and choose this folder:

     ${GREEN}${INSTALL_DIR}${RESET}

  4. Pin Scopes to your toolbar, then press ${BOLD}Alt+S${RESET} on any tab to enable scopes.

${DIM}To upgrade, just re-run this install command — it overwrites $INSTALL_DIR in place,
and Chrome will auto-refresh the loaded extension next time you open it.${RESET}

${DIM}Repo:    https://github.com/$REPO${RESET}
${DIM}Issues:  https://github.com/$REPO/issues${RESET}

EOF
