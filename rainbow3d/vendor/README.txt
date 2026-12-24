three.js 0.188.0 (MIT), files copied unchanged from the npm package: build/three.module.js, build/three.core.js, examples/jsm/controls/OrbitControls.js, examples/jsm/webxr/VRButton.js

OrbitControls.js imports './three.module.js' instead of 'three', so the page needs no
import map and runs under a Content-Security-Policy of script-src 'self'.
