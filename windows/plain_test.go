package main

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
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
	for _, in := range []string{"javascript:alert(1)", "file:///C:/Windows/System32/calc.exe", `\\server\share\a.exe`, "ms-settings:", "https://", "https://u:p@bad.example/", "calc.exe", `https://a.example/?a" --x`, "https://a.example/a b", "https://a.example/" + strings.Repeat("a", 2100)} {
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

func TestBackup(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "backup")
	text := func(s string) string { return `{"format":"hacknyang-backup","x":"` + s + `"}` }
	if l := listBackups(dir); l == nil || len(l) != 0 {
		t.Error("없는 폴더는 빈 목록이다", l)
	}
	day := time.Date(2026, 12, 1, 9, 0, 0, 0, time.Local)
	for i := 0; i < 10; i++ {
		if err := writeBackup(dir, text("가"), day.AddDate(0, 0, i)); err != nil {
			t.Fatal(err)
		}
	}
	if err := writeBackup(dir, text("나"), day.AddDate(0, 0, 9)); err != nil { // 같은 날은 새것으로 바꾼다
		t.Fatal(err)
	}
	_ = os.WriteFile(filepath.Join(dir, "secret.txt"), []byte("x"), 0o600)
	l := listBackups(dir)
	if len(l) != 7 || l[0].Name != "backup-20261210.hnback" || l[6].Name != "backup-20261204.hnback" {
		t.Error(l)
	}
	if o, err := readBackup(dir, l[0].Name); err != nil || o.Text != text("나") {
		t.Error(o, err)
	}
	if left, _ := filepath.Glob(filepath.Join(dir, "*.tmp")); len(left) != 0 {
		t.Error("적다 만 파일이 남았다", left)
	}
	for _, n := range []string{"secret.txt", `..\backup\backup-20261210.hnback`, "../backup-20261210.hnback", "backup-20261210.hnback:x", "", "backup-20261210.hnback\n", "backup-20000101.hnback"} {
		if o, err := readBackup(dir, n); err == nil {
			t.Errorf("%q 를 읽었다: %v", n, o)
		}
	}
	for _, s := range []string{"", "MZ", `{"format":"x"}`} {
		if writeBackup(dir, s, day) == nil {
			t.Errorf("%q 를 적었다", s)
		}
	}
}

func TestBridge(t *testing.T) {
	a, b := newKey(), newKey()
	if len(a) != 64 || a == b || !sameKey(a, a) || sameKey(a, b) || sameKey("", "") || sameKey("", a) {
		t.Error("열쇠가 이상하다")
	}
	got := bridgeWith("((A)=>{})\n", `k"1`, fileURL(`C:\사용자\#1\guide.html`), openedInParts(&opened{`</script>".hnflow`, "x"}, 1))
	if want := `((A)=>{})("k\"1","file:///C:/%EC%82%AC%EC%9A%A9%EC%9E%90/%231/guide.html",{"name":"\u003c/script\u003e\".hnflow","parts":1});`; got != want {
		t.Errorf("%s\n%s", got, want)
	}
}
