#!/usr/bin/env bash
# Sets up Developer ID signing and notarisation for the Mac app, on the Mac, in this order:
#
#   scripts/mac-signing.sh request
#       Makes a private key and a certificate signing request (CSR) in ~/.polarity-signing.
#       Upload the .certSigningRequest at developer.apple.com > Certificates > + >
#       "Developer ID Application" (G2 Sub-CA) and download the .cer.
#
#   scripts/mac-signing.sh install ~/Downloads/developerID_application.cer
#       Joins the certificate and the key into a password-protected .p12, imports it into the
#       login keychain (for local builds), and sets the GitHub secrets APPLE_CERTIFICATE,
#       APPLE_CERTIFICATE_PASSWORD and APPLE_TEAM_ID. Deletes the unprotected key afterwards.
#
#   scripts/mac-signing.sh upload-p12
#       Only if 'install' stopped before GitHub: sends the existing .p12 (asks its password).
#
#   scripts/mac-signing.sh notary-api ~/Downloads/AuthKey_ABC123XYZ.p8 <issuer-id>
#       Notarisation with an App Store Connect API key (recommended): sets APPLE_API_KEY,
#       APPLE_API_ISSUER and APPLE_API_KEY_P8, and stores a notarytool profile for local tests.
#   or
#   scripts/mac-signing.sh notary-appleid <apple-account-email>
#       Notarisation with an app-specific password: sets APPLE_ID, APPLE_PASSWORD (and uses the
#       team ID from the certificate), and stores the same notarytool profile.
#
#   scripts/mac-signing.sh build
#       A local build signed with the Developer ID, notarised and stapled, then checked: proof
#       that the certificate and the notarisation work before a release build on GitHub.
#
#   scripts/mac-signing.sh check "/Applications/Polarity Transcribe.app"
#       What Gatekeeper says about a built app.
#
# Passwords are asked for here, in your own terminal, and go straight into the keychain and
# GitHub; they are never written to a file or shown. Keep the .p12, its password and the .p8 in a
# password manager: Apple does not let you download them again. See docs/BUILDING.md, "Signing
# the Mac app".
set -euo pipefail

DIR="$HOME/.polarity-signing"
REPO="$(cd "$(dirname "$0")/.." && pwd)"
PROFILE="polarity-notary" # the notarytool keychain profile for local tests
OPENSSL=/usr/bin/openssl  # LibreSSL: its .p12 files import into the macOS keychain

say() { printf '\033[1m%s\033[0m\n' "$*"; }
die() { printf 'error: %s\n' "$*" >&2; exit 1; }
gh_secret() { (cd "$REPO" && gh secret set "$1" >/dev/null) && echo "  GitHub secret $1 set"; }

cmd="${1:-}"
case "$cmd" in
request)
  mkdir -p "$DIR" && chmod 700 "$DIR"
  [ -e "$DIR/developer-id.key" ] && die "$DIR/developer-id.key exists already; delete it first if you really want a new one"
  "$OPENSSL" req -new -newkey rsa:2048 -nodes \
    -keyout "$DIR/developer-id.key" \
    -out "$DIR/DeveloperID.certSigningRequest" \
    -subj "/CN=Polarity Transcribe Developer ID/C=BE" 2>/dev/null
  chmod 600 "$DIR/developer-id.key"
  say "Made $DIR/DeveloperID.certSigningRequest"
  echo "Next: developer.apple.com > Certificates > + > Developer ID Application (G2 Sub-CA),"
  echo "upload that file, download the .cer, then: scripts/mac-signing.sh install <the .cer>"
  ;;

install)
  cer="${2:-}"
  [ -f "$cer" ] || die "usage: $0 install <developerID_application.cer>"
  [ -f "$DIR/developer-id.key" ] || die "no private key in $DIR (run 'request' first, on this Mac)"
  pem="$DIR/developer-id.pem"
  "$OPENSSL" x509 -inform DER -in "$cer" -out "$pem" 2>/dev/null || "$OPENSSL" x509 -in "$cer" -out "$pem"
  subject="$("$OPENSSL" x509 -in "$pem" -noout -subject)"
  case "$subject" in *"Developer ID Application"*) ;; *) die "not a Developer ID Application certificate: $subject" ;; esac
  # The certificate must belong to the key made by 'request'.
  [ "$("$OPENSSL" x509 -in "$pem" -noout -modulus)" = "$("$OPENSSL" rsa -in "$DIR/developer-id.key" -noout -modulus 2>/dev/null)" ] \
    || die "this certificate was not made from the request in $DIR"
  team="$(printf '%s\n' "$subject" | sed -n 's/.*OU *= *\([A-Z0-9]\{10\}\).*/\1/p')"
  [ -n "$team" ] || die "no team ID in the certificate's subject: $subject"
  say "Certificate: $subject"

  read -r -s -p "A new password for the .p12 (keep it in your password manager): " P12_PASS; echo
  read -r -s -p "Same password again: " again; echo
  [ "$P12_PASS" = "$again" ] && [ -n "$P12_PASS" ] || die "the passwords differ or are empty"
  export P12_PASS
  p12="$DIR/DeveloperID.p12"
  "$OPENSSL" pkcs12 -export -inkey "$DIR/developer-id.key" -in "$pem" \
    -name "Polarity Transcribe Developer ID" -out "$p12" -passout env:P12_PASS
  chmod 600 "$p12"

  login="$HOME/Library/Keychains/login.keychain-db"
  if security import "$p12" -k "$login" -P "$P12_PASS" -T /usr/bin/codesign >/dev/null 2>&1; then
    echo "  imported into the login keychain"
  else
    echo "  already in the login keychain"
  fi
  # codesign only trusts the certificate with Apple's intermediate next to it, which a Mac
  # without Xcode does not have. Anything else than Apple's would not chain to Apple's root, and
  # find-identity -v below would still say no.
  if ! security find-certificate -c "Developer ID Certification Authority" "$login" /Library/Keychains/System.keychain >/dev/null 2>&1; then
    curl -fsSL https://www.apple.com/certificateauthority/DeveloperIDG2CA.cer -o "$DIR/DeveloperIDG2CA.cer"
    security import "$DIR/DeveloperIDG2CA.cer" -k "$login" >/dev/null
    rm -f "$DIR/DeveloperIDG2CA.cer"
    echo "  added Apple's intermediate certificate (Developer ID Certification Authority G2)"
  fi
  security find-identity -v -p codesigning | grep "Developer ID Application" || die "the keychain shows no valid Developer ID identity"

  base64 -i "$p12" | gh_secret APPLE_CERTIFICATE
  printf '%s' "$P12_PASS" | gh_secret APPLE_CERTIFICATE_PASSWORD
  printf '%s' "$team" | gh_secret APPLE_TEAM_ID
  unset P12_PASS again

  # The key now lives in the keychain and, password-protected, in the .p12.
  rm -P "$DIR/developer-id.key" 2>/dev/null || rm -f "$DIR/developer-id.key"
  rm -f "$pem" "$DIR/DeveloperID.certSigningRequest"
  say "Done. Team ID: $team. Put $p12 and its password in your password manager."
  ;;

upload-p12)
  # The .p12 made by 'install' to GitHub, when 'install' stopped before that step.
  p12="$DIR/DeveloperID.p12"
  [ -f "$p12" ] || die "no $p12 (run 'install' first)"
  read -r -s -p "The password of $p12: " P12_PASS; echo
  export P12_PASS
  "$OPENSSL" pkcs12 -in "$p12" -noout -passin env:P12_PASS 2>/dev/null || die "wrong password for $p12"
  team="$(security find-identity -v -p codesigning | sed -n 's/.*Developer ID Application: .*(\([A-Z0-9]\{10\}\))".*/\1/p' | head -1)"
  [ -n "$team" ] || die "no valid Developer ID identity in the keychain"
  base64 -i "$p12" | gh_secret APPLE_CERTIFICATE
  printf '%s' "$P12_PASS" | gh_secret APPLE_CERTIFICATE_PASSWORD
  printf '%s' "$team" | gh_secret APPLE_TEAM_ID
  unset P12_PASS
  rm -f "$DIR/developer-id.key" "$DIR/developer-id.pem" "$DIR/DeveloperID.certSigningRequest"
  say "Done. Team ID: $team. Put $p12 and its password in your password manager."
  ;;

notary-api)
  p8="${2:-}"; issuer="${3:-}"
  [ -f "$p8" ] && [ -n "$issuer" ] || die "usage: $0 notary-api <AuthKey_KEYID.p8> <issuer-id>"
  keyid="$(basename "$p8" .p8)"; keyid="${keyid#AuthKey_}"
  [ ${#keyid} -eq 10 ] || die "could not read the key ID from the file name (expected AuthKey_<10 characters>.p8)"
  mkdir -p "$DIR" && chmod 700 "$DIR"
  [ "$(cd "$(dirname "$p8")" && pwd)" = "$DIR" ] || cp "$p8" "$DIR/"
  chmod 600 "$DIR/$(basename "$p8")"
  xcrun notarytool store-credentials "$PROFILE" --key "$DIR/$(basename "$p8")" --key-id "$keyid" --issuer "$issuer"
  # Not secret: lets 'build' notarise with the key file if the keychain profile goes missing.
  printf 'KEY_ID=%s\nISSUER=%s\nKEY=%s\n' "$keyid" "$issuer" "$DIR/$(basename "$p8")" > "$DIR/notary-api.txt"
  printf '%s' "$keyid" | gh_secret APPLE_API_KEY
  printf '%s' "$issuer" | gh_secret APPLE_API_ISSUER
  gh_secret APPLE_API_KEY_P8 < "$p8"
  say "Done. Keep $DIR/$(basename "$p8") in your password manager too."
  ;;

notary-appleid)
  apple_id="${2:-}"
  [ -n "$apple_id" ] || die "usage: $0 notary-appleid <apple-account-email>"
  team="$(security find-identity -v -p codesigning | sed -n 's/.*Developer ID Application: .*(\([A-Z0-9]\{10\}\))".*/\1/p' | head -1)"
  [ -n "$team" ] || die "run 'install' first (no Developer ID identity in the keychain)"
  read -r -s -p "App-specific password (account.apple.com > Sign-In and Security): " APP_PASS; echo
  [ -n "$APP_PASS" ] || die "empty password"
  xcrun notarytool store-credentials "$PROFILE" --apple-id "$apple_id" --team-id "$team" --password "$APP_PASS"
  printf '%s' "$apple_id" | gh_secret APPLE_ID
  printf '%s' "$APP_PASS" | gh_secret APPLE_PASSWORD
  unset APP_PASS
  say "Done."
  ;;

build)
  # A local release build signed with the Developer ID and notarised with the profile above:
  # the same result as the release workflow, without the update packages.
  identity="$(security find-identity -v -p codesigning | grep -o '"Developer ID Application: [^"]*"' | head -1 | tr -d '"')"
  [ -n "$identity" ] || die "no Developer ID identity in the keychain (run 'install' first)"
  cd "$REPO"
  export MACOSX_DEPLOYMENT_TARGET=13.3
  tmp="$(mktemp -d)"
  conf="$tmp/signing.json"
  printf '{"bundle":{"createUpdaterArtifacts":false,"macOS":{"signingIdentity":"%s"}}}\n' "$identity" > "$conf"
  npx tauri build --bundles app --features metal --config src-tauri/tauri.release.conf.json --config "$conf"
  app="$REPO/target/release/bundle/macos/Polarity Transcribe.app"
  zip="$tmp/app.zip"
  ditto -c -k --keepParent "$app" "$zip"
  say "Sending to Apple's notary service (usually a few minutes)…"
  if xcrun notarytool history --keychain-profile "$PROFILE" >/dev/null 2>&1; then
    creds=(--keychain-profile "$PROFILE")
  elif [ -f "$DIR/notary-api.txt" ]; then
    # shellcheck disable=SC1091
    . "$DIR/notary-api.txt"
    creds=(--key "$KEY" --key-id "$KEY_ID" --issuer "$ISSUER")
  else
    die "no notarytool profile '$PROFILE' and no $DIR/notary-api.txt (run 'notary-api' again)"
  fi
  xcrun notarytool submit "$zip" "${creds[@]}" --wait
  rm -rf "$tmp"
  xcrun stapler staple "$app"
  "$0" check "$app"
  ;;

check)
  app="${2:-/Applications/Polarity Transcribe.app}"
  [ -d "$app" ] || die "no app at $app"
  codesign -dv --verbose=2 "$app" 2>&1 | grep -E "Authority=Developer|TeamIdentifier|flags|Timestamp" || true
  codesign --verify --deep --strict "$app" && echo "signature: valid"
  spctl -a -vvv -t exec "$app" 2>&1 || true
  xcrun stapler validate "$app" || true
  ;;

*)
  awk 'NR > 1 && /^#/ { sub(/^# ?/, ""); print; next } NR > 1 { exit }' "$0"
  exit 1
  ;;
esac
