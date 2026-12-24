package main

import (
	"strings"
	"testing"
)

func TestSafeName(t *testing.T) {
	for in, want := range map[string]string{
		"신입 입사.html": "신입 입사.html", `..\..\Startup\a.html`: "Startup a.html", "a:b.hnflow": "a b.hnflow", ".html": "업무 흐름.html", "CON\x00.HTML": "CON.html",
		"새내기.hnrun": "새내기.hnrun", "진행 관리 2026-12-24.csv": "진행 관리 2026-12-24.csv", "마감.ICS": "마감.ics", "백업.hnback": "백업.hnback",
	} {
		if got, ok := safeName(in); !ok || got != want {
			t.Errorf("%q: %q, %v", in, got, ok)
		}
	}
	for _, in := range []string{"a.exe", "a.html.bat", "a.csv.lnk", "a.url", "a", ""} {
		if got, ok := safeName(in); ok {
			t.Errorf("%q 를 받았다: %q", in, got)
		}
	}
	if withExt(`C:\a.exe`, ".html") != `C:\a.exe.html` || withExt(`C:\a.HTML`, ".html") != `C:\a.HTML` {
		t.Error("withExt")
	}
}

func TestWebLink(t *testing.T) {
	if got, ok := webLink("https://ok.example/길"); !ok || !strings.HasPrefix(got, "https://ok.example/") {
		t.Error(got, ok)
	}
	for _, in := range []string{"javascript:alert(1)", "file:///C:/Windows/System32/calc.exe", `\\server\share\a.exe`, "ms-settings:", "https://", "https://u:p@bad.example/", "calc.exe", "https://a.example/" + strings.Repeat("a", 2100)} {
		if got, ok := webLink(in); ok {
			t.Errorf("%q 를 받았다: %q", in, got)
		}
	}
}

func TestPage(t *testing.T) {
	if got := fileURL(`C:\Users\홍 길동\a.html`); got != "file:///C:/Users/%ED%99%8D%20%EA%B8%B8%EB%8F%99/a.html" {
		t.Error(got)
	}
	p := pageWith(page, &opened{"a.hnflow", "</script><script>x</script>"})
	if strings.Count(p, "<script") != strings.Count(page, "<script")+1 || !strings.Contains(p, `id="opened"`) {
		t.Error("연 파일의 글이 태그가 됐다")
	}
	if !strings.Contains(page, "Content-Security-Policy") {
		t.Error("CSP 가 없는 화면을 묶었다")
	}
}

func TestSplit(t *testing.T) {
	text := strings.Repeat("가나 a", 1000)
	p := split(&opened{"a", text}, 7)
	if strings.Join(p, "") != text || len(p) < 1000 {
		t.Error("나눈 글을 이으면 달라진다")
	}
	for _, x := range p {
		if len(x) > 7 || !strings.HasPrefix(strings.ToValidUTF8(x, "\x00"), x) {
			t.Errorf("글자 가운데를 잘랐다: %q", x)
		}
	}
	if split(nil, 7) != nil || openedInParts(nil, 0) != "null" || openedInParts(&opened{"</script>", ""}, 0) != `{"name":"\u003c/script\u003e","parts":0}` {
		t.Error("openedInParts")
	}
}
