package main

import (
	"errors"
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

// 저장소가 사라진 뒤 새로 만든 흐름 하나짜리 백업이, 그날의 멀쩡한 백업을 덮으면 안 된다
func TestBackupKeepsWhatIsGone(t *testing.T) {
	dir, day := filepath.Join(t.TempDir(), "backup"), time.Date(2026, 12, 1, 9, 0, 0, 0, time.Local)
	text := func(ids ...string) string {
		return `{"format":"hacknyang-backup","docs":[{"id":"` + strings.Join(ids, `"},{"id":"`) + `"}]}`
	}
	put := func(d time.Time, ids ...string) {
		if err := writeBackup(dir, text(ids...), d); err != nil {
			t.Fatal(err)
		}
	}
	put(day, "a")
	put(day, "a", "b") // 늘기만 했으면 하나로 둔다
	if l := listBackups(dir); len(l) != 1 {
		t.Error(l)
	}
	put(day, "c")
	l := listBackups(dir)
	if len(l) != 2 || l[0].Name != "backup-20261201.hnback" || l[1].Name != "backup-20261201-1.hnback" {
		t.Fatal(l)
	}
	if o, err := readBackup(dir, l[1].Name); err != nil || o.Text != text("a", "b") {
		t.Error("앞의 백업이 사라졌다", o, err)
	}
	for i := 0; i < 20; i++ { // 되풀이해도 끝없이 늘지 않고, 그날 처음 것은 남는다
		put(day, string(rune('d'+i)))
	}
	if o, err := readBackup(dir, "backup-20261201-1.hnback"); len(listBackups(dir)) > 6 || err != nil || o.Text != text("a", "b") {
		t.Error(listBackups(dir), err)
	}
	for i := 1; i <= 6; i++ { // 이레 치는 날로 센다
		put(day.AddDate(0, 0, i), "z")
	}
	if o, err := readBackup(dir, "backup-20261201-1.hnback"); err != nil || o.Text != text("a", "b") {
		t.Error("이레가 지나기 전에 치웠다", err)
	}
	put(day.AddDate(0, 0, 7), "z")
	if l := listBackups(dir); len(l) != 7 || l[6].Name != "backup-20261202.hnback" {
		t.Error(l)
	}
}

func TestBackupClock(t *testing.T) {
	dir, now := t.TempDir(), time.Now()
	ok := `{"format":"hacknyang-backup","docs":[]}`
	for i := 1; i <= 9; i++ { // 시계가 앞서 있던 때에 만든 것
		_ = os.WriteFile(filepath.Join(dir, "backup-"+now.AddDate(1, 0, i).Format("20060102")+".hnback"), []byte(ok), 0o600)
	}
	old, young := filepath.Join(dir, "writing-1.tmp"), filepath.Join(dir, "writing-2.tmp")
	_ = os.WriteFile(old, []byte("x"), 0o600)
	_ = os.WriteFile(young, []byte("x"), 0o600)
	_ = os.Chtimes(old, now.Add(-25*time.Hour), now.Add(-25*time.Hour))
	if err := writeBackup(dir, ok, now); err != nil {
		t.Fatal(err)
	}
	if _, err := readBackup(dir, "backup-"+now.Format("20060102")+".hnback"); err != nil {
		t.Error("방금 만든 백업을 치웠다")
	}
	if _, err := os.Stat(old); err == nil {
		t.Error("쓰다 만 파일이 남았다")
	}
	if _, err := os.Stat(young); err != nil {
		t.Error("다른 창이 쓰고 있을 수 있는 파일을 지웠다")
	}
}

func TestTransfer(t *testing.T) {
	var q transfer
	if q.put(1, 0, backupMax+1, "x") || q.put(1, 1, 4, "x") || !q.put(1, 0, 4, "한") {
		t.Fatal("first")
	}
	if _, ok := q.take(1); ok {
		t.Fatal("partial")
	}
	if q.put(2, 1, 4, "x") || q.put(1, 1, 4, "xx") || !q.put(1, 1, 4, "x") {
		t.Fatal("bounds")
	}
	if s, ok := q.take(1); !ok || s != "한x" {
		t.Fatal("wrong content")
	}
	if _, ok := q.take(1); ok {
		t.Fatal("reused content")
	}
}

func TestSaveText(t *testing.T) {
	p := filepath.Join(t.TempDir(), "계획.hnflow")
	if err := saveText(p, "옛것"); err != nil {
		t.Fatal(err)
	}
	was := writeAll
	writeAll = func(f *os.File, s string) error { _, _ = f.WriteString(s[:1]); return errors.New("자리가 없음") } // 적는 도중에 디스크가 가득 찼다
	err := saveText(p, "new")
	writeAll = was
	if b, _ := os.ReadFile(p); err == nil || string(b) != "옛것" {
		t.Errorf("저장이 실패했는데 옛 파일이 바뀌었다: %q %v", b, err)
	}
	// 이름도 바꿀 수 없고 덮어쓸 수도 없으면(여기서는 폴더로 흉내 낸다), 다 적은 것을 버리지 않고 어디 있는지 알린다
	d := filepath.Join(t.TempDir(), "막힌 곳")
	_ = os.MkdirAll(filepath.Join(d, "x"), 0o700)
	err = saveText(d, "하나뿐인 것")
	left, _ := filepath.Glob(filepath.Join(filepath.Dir(d), "HackNyang-*.tmp"))
	if err == nil || len(left) != 1 || !strings.Contains(err.Error(), filepath.Base(left[0])) {
		t.Fatal("다 적은 것을 잃었다", err, left)
	}
	if b, _ := os.ReadFile(left[0]); string(b) != "하나뿐인 것" {
		t.Errorf("%q", b)
	}
	if err := saveText(p, "새것"); err != nil {
		t.Error(err)
	}
	if b, _ := os.ReadFile(p); string(b) != "새것" {
		t.Errorf("%q", b)
	}
	if l, _ := os.ReadDir(filepath.Dir(p)); len(l) != 1 {
		t.Error("쓰다 만 파일이 남았다", l)
	}
	for _, c := range []struct {
		picked, path string
		ask          bool
	}{{p, p, false}, {strings.TrimSuffix(p, ".hnflow"), p, true}, {p + ".txt", p + ".txt.hnflow", false}} {
		if got, ask := finalPath(c.picked, ".hnflow"); got != c.path || ask != c.ask {
			t.Errorf("%q: %q %v", c.picked, got, ask)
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
