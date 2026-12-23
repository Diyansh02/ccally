#!/bin/bash
# Builds the Mac app into dist/. Needs only Apple's Command Line Tools (xcode-select --install).
set -euo pipefail
cd "$(dirname "$0")/.."
NAME="$(cat mac/name)"; ID="io.github.diyansh02.$(echo "$NAME" | tr 'A-Z' 'a-z')"; FLAGS=(-O); OUT="dist/$NAME.app"
if [ "${1:-}" = "--selftest" ]; then FLAGS=(-D SELFTEST); ID="$ID.selftest"; OUT="dist/selftest/$NAME.app"; fi
npm run --silent build
rm -rf "$OUT"; mkdir -p "$OUT/Contents/MacOS" "$OUT/Contents/Resources/web/vendor"
W="$OUT/Contents/Resources/web"
cp index.html styles.css app.bundle.js "$W/"; cp vendor/*.js "$W/vendor/"; cp -R data "$W/data"
if [ "${1:-}" = "--selftest" ]; then cp mac/selftest.js "$OUT/Contents/Resources/"; fi
swiftc "${FLAGS[@]}" -swift-version 5 -parse-as-library -target arm64-apple-macos13.0 mac/Shell.swift mac/SelfTest.swift -o "$OUT/Contents/MacOS/$NAME-arm64"
swiftc "${FLAGS[@]}" -swift-version 5 -parse-as-library -target x86_64-apple-macos13.0 mac/Shell.swift mac/SelfTest.swift -o "$OUT/Contents/MacOS/$NAME-x86_64"
lipo -create "$OUT/Contents/MacOS/$NAME-arm64" "$OUT/Contents/MacOS/$NAME-x86_64" -output "$OUT/Contents/MacOS/$NAME"; rm "$OUT/Contents/MacOS/$NAME-"*
cp mac/icon.icns "$OUT/Contents/Resources/icon.icns"
cat > "$OUT/Contents/Info.plist" <<P
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleName</key><string>$NAME</string><key>CFBundleExecutable</key><string>$NAME</string><key>CFBundleIdentifier</key><string>$ID</string>
<key>CFBundleShortVersionString</key><string>1.0.0</string><key>CFBundleVersion</key><string>1</string><key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleIconFile</key><string>icon</string><key>LSMinimumSystemVersion</key><string>13.0</string><key>NSHighResolutionCapable</key><true/>
<key>LSApplicationCategoryType</key><string>public.app-category.education</string>
</dict></plist>
P
codesign --force --sign - --options runtime --entitlements mac/app.entitlements "$OUT"
codesign --verify --strict "$OUT" && echo "Built $OUT"
