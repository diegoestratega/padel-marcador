set -e
rm -rf dist && mkdir -p dist/lib
cp index.html telefonos.html telefonos.js app.js engine.js signs.js link.js code.js sw.js manifest.webmanifest icon.svg icon.png dist/
cp -r node_modules/@mediapipe/tasks-vision/wasm dist/lib/wasm
cp node_modules/@mediapipe/tasks-vision/vision_bundle.mjs dist/lib/
cp node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-700-normal.woff2 dist/lib/font.woff2
cp node_modules/qrcode-generator/dist/qrcode.mjs dist/lib/qr.mjs
curl -fsSL -o dist/lib/hand_landmarker.task "${MODEL_URL:-https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task}"
test "$(wc -c < dist/lib/hand_landmarker.task)" -gt 5000000
ls -la dist/lib
