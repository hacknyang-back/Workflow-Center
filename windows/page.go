package main

import _ "embed"

// tools/build-windows.mjs 가 dist/guide.html 과 이름을 여기로 옮겨 놓고 묶는다.

//go:embed gen/guide.html
var page string

//go:embed gen/title.txt
var title string

//go:embed bridge.js
var bridge string

//go:embed selftest.js
var selftest string
