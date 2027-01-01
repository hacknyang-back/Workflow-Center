package main

import (
	"crypto/rand"
	"crypto/subtle"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"
)

// Windows 가 아니어도 시험할 수 있는 부분만 모았다.

// 저장할 수 있는 종류와 저장 창에 보일 이름. 여기에 없는 확장자는 저장하지 않는다.
var kinds = map[string]string{".html": "웹페이지", ".hnflow": "업무 흐름", ".hnrun": "진행 파일", ".hnback": "백업 파일", ".csv": "표", ".ics": "달력"}

// 화면이 부탁한 이름을 그대로 믿지 않는다. 폴더 표시와 쓸 수 없는 글자를 빼고, 정해진 확장자만 받는다.
func safeName(name string) (string, bool) {
	ext := strings.ToLower(filepath.Ext(name))
	if kinds[ext] == "" {
		return "", false
	}
	base := strings.Map(func(r rune) rune {
		if unicode.IsControl(r) || strings.ContainsRune(`<>:"/\|?*`, r) {
			return ' '
		}
		return r
	}, strings.TrimSuffix(name, filepath.Ext(name)))
	r := []rune(strings.Trim(strings.Join(strings.Fields(base), " "), ". "))
	if len(r) > 80 {
		r = r[:80]
	}
	if len(r) == 0 {
		r = []rune("업무 흐름")
	}
	return string(r) + ext, true
}

// 고른 파일 이름에 확장자가 없거나 다르면 원래 확장자를 붙인다. 실행 파일로 저장되는 일을 막는다.
func withExt(path, ext string) string {
	if strings.EqualFold(filepath.Ext(path), ext) {
		return path
	}
	return path + ext
}

// 저장 창은 사람이 고른 이름만 보고 덮어쓸지 묻는다. 확장자를 붙여 이름이 달라졌는데 그 파일이 이미 있으면 여기서 다시 물어야 한다.
func finalPath(picked, ext string) (path string, ask bool) {
	path = withExt(picked, ext)
	if path == picked {
		return path, false
	}
	_, err := os.Lstat(path)
	return path, err == nil
}

var writeAll = func(f *os.File, text string) error { _, err := f.WriteString(text); return err }

// 옆에 다 적은 뒤에 이름을 바꾼다. 적다가 자리가 모자라거나 꺼져도 먼저 있던 파일은 그대로다.
func saveText(path, text string) error {
	if real, err := filepath.EvalSymlinks(path); err == nil {
		path = real
	}
	f, err := os.CreateTemp(filepath.Dir(path), "HackNyang-*.tmp")
	if err != nil {
		return err
	}
	if err = finish(f, text); err != nil {
		_ = os.Remove(f.Name())
		return err
	}
	// 교체할 수 없어도 원본을 열어 잘라 쓰지 않는다. 완성된 사본은 보존한다.
	if err = os.Rename(f.Name(), path); err != nil {
		return fmt.Errorf("%w (다 적은 내용은 같은 폴더의 %s 에 있습니다)", err, filepath.Base(f.Name()))
	}
	return nil
}

func finish(f *os.File, text string) error {
	err := writeAll(f, text)
	if e := f.Sync(); err == nil {
		err = e
	}
	if e := f.Close(); err == nil {
		err = e
	}
	return err
}

// 큰 HTML을 한 번에 JSON으로 건네면 WebView2, UTF-16, Go가 여러 벌을 만든다.
// 한 창에서 한 문서만 순서대로 받고 완성된 문자열에만 저장 권한을 넘긴다.
type transfer struct {
	buf            strings.Builder
	id, next, size int
}

func (t *transfer) put(id, part, size int, text string) bool {
	if id <= 0 || size < 1 || size > backupMax || len(text) == 0 || len(text) > 1<<20 || part < 0 || part >= 512 {
		return false
	}
	if part == 0 {
		*t = transfer{id: id, size: size}
		t.buf.Grow(size)
	}
	if id != t.id || part != t.next || size != t.size || len(text) > size-t.buf.Len() {
		return false
	}
	t.buf.WriteString(text)
	t.next++
	return true
}
func (t *transfer) take(id int) (string, bool) {
	if id <= 0 || id != t.id || t.buf.Len() != t.size {
		return "", false
	}
	out := t.buf.String()
	*t = transfer{}
	return out, true
}

// 흐름 안의 주소는 http 와 https 만 기본 브라우저로 넘긴다.
func webLink(raw string) (string, bool) {
	u, err := url.Parse(raw)
	if err != nil || (u.Scheme != "https" && u.Scheme != "http") || u.Host == "" || u.User != nil || len(raw) > 2000 || strings.ContainsAny(raw, "\"<> \t\r\n") {
		return "", false
	}
	return u.String(), true
}

func fileURL(path string) string {
	p := strings.ReplaceAll(path, `\`, "/")
	if !strings.HasPrefix(p, "/") {
		p = "/" + p
	}
	return (&url.URL{Scheme: "file", Path: p}).String()
}

type opened struct {
	Name string `json:"name"`
	Text string `json:"text"`
}

// 두 번 눌러 연 파일을 화면에 건네는 글. json.Marshal 이 < > & 를 \u003c 꼴로 바꿔 태그가 되지 않는다.
func openedJSON(o *opened) string {
	if o == nil {
		return "null"
	}
	b, _ := json.Marshal(o)
	return string(b)
}

// 붙은 파일이 있으면 글이 수십 MB 가 된다. 한 번에 건네면 WebView2 가 받지 못할 수 있어 나누어 건넨다.
func split(o *opened, size int) []string {
	if o == nil {
		return nil
	}
	var out []string
	for t := strings.ToValidUTF8(o.Text, "?"); t != ""; {
		n := min(size, len(t))
		for n < len(t) && !utf8.RuneStart(t[n]) {
			n--
		}
		out, t = append(out, t[:n]), t[n:]
	}
	return out
}

func openedInParts(o *opened, parts int) string {
	if o == nil {
		return "null"
	}
	b, _ := json.Marshal(map[string]any{"name": o.Name, "parts": parts})
	return string(b)
}

// 켤 때마다 새로 만드는 통로의 열쇠
func newKey() string {
	b := make([]byte, 32)
	_, _ = rand.Read(b) // 실패하면 프로그램이 멈춘다(Go 1.24 부터)
	return hex.EncodeToString(b)
}

func sameKey(a, b string) bool {
	return b != "" && subtle.ConstantTimeCompare([]byte(a), []byte(b)) == 1
}

// 화면에 먼저 넣는 글. opened 는 openedInParts 가 만든 JSON 이다.
func bridgeWith(script, key, index, opened string) string {
	k, _ := json.Marshal(key)
	i, _ := json.Marshal(index)
	return fmt.Sprintf("%s(%s,%s,%s);", strings.TrimSpace(script), k, i, opened)
}

// WebView2 가 없을 때 기본 브라우저로 여는 화면
func pageWith(page string, o *opened) string {
	if o == nil {
		return page
	}
	return strings.Replace(page, `<div id="app"></div>`, `<div id="app"></div>`+"\n"+`<script type="application/json" id="opened">`+openedJSON(o)+`</script>`, 1)
}

// ── 자동 백업 ──
// 브라우저 저장소가 통째로 망가져도 되살릴 수 있게, 자료 폴더의 backup 에 하루에 하나씩 둔다.
// 화면은 내용만 건넨다. 어디에 어떤 이름으로 쓸지는 여기서 정하고, 읽을 때도 이 폴더의 정해진 이름만 받는다.
const (
	backupKeep = 7 // 며칠 치를 두는가
	backupMore = 4 // 그날의 것을 덮지 않고 따로 두는 수
	backupMax  = 64 << 20
	backupPart = 1 << 19
)

var backupName = regexp.MustCompile(`^backup-(\d{8})(-\d)?\.hnback$`)

type backupInfo struct {
	Name string `json:"name"`
	At   string `json:"at"`
	Size int64  `json:"size"`
}

// 다른 이름으로 다 적은 뒤에 이름을 바꾼다. 적다가 꺼져도 지난 백업은 그대로 있다.
func writeBackup(dir, text string, now time.Time) error {
	if len(text) > backupMax || !strings.HasPrefix(text, `{"format":"hacknyang-backup"`) {
		return errors.New("백업할 수 없는 내용입니다.")
	}
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return err
	}
	f, err := os.CreateTemp(dir, "writing-*.tmp")
	if err != nil {
		return err
	}
	defer os.Remove(f.Name()) // 이름을 바꾼 뒤에는 지울 것이 없다
	if err := finish(f, text); err != nil {
		return err
	}
	name := "backup-" + now.Format("20060102")
	path := filepath.Join(dir, name+".hnback")
	if old, err := os.ReadFile(path); err == nil && losesFlow(old, []byte(text)) {
		// 저장소가 사라졌거나 흐름을 지운 뒤다. 그날의 백업을 덮으면 사라진 흐름을 되살릴 길이 없어진다
		for i := 1; i <= backupMore; i++ {
			aside := filepath.Join(dir, fmt.Sprintf("%s-%d.hnback", name, i))
			if _, err := os.Lstat(aside); err != nil || i == backupMore { // 자리가 다 찼으면 마지막 것만 바꾼다
				if err := os.Rename(path, aside); err != nil {
					return err
				}
				break
			}
		}
	}
	if err := os.Rename(f.Name(), path); err != nil {
		return err
	}
	tidyBackups(dir, now)
	return nil
}

// 옛 백업에 있던 흐름이 새 백업에는 없는가
func losesFlow(old, text []byte) bool {
	type pack struct {
		Docs []struct {
			ID string `json:"id"`
		} `json:"docs"`
	}
	var a, b pack
	if json.Unmarshal(old, &a) != nil || json.Unmarshal(text, &b) != nil {
		return false
	}
	has := map[string]bool{}
	for _, d := range b.Docs {
		has[d.ID] = true
	}
	for _, d := range a.Docs {
		if !has[d.ID] {
			return true
		}
	}
	return false
}

// 이레 치만 남기고, 쓰다 만 파일을 치운다. 시계가 앞서 있던 때의 백업이 있어도 오늘 것은 지우지 않는다.
func tidyBackups(dir string, now time.Time) {
	days, today := map[string]bool{}, now.Format("20060102")
	for _, b := range listBackups(dir) {
		day := backupName.FindStringSubmatch(b.Name)[1]
		if len(days) < backupKeep {
			days[day] = true
		}
		if !days[day] && day != today {
			_ = os.Remove(filepath.Join(dir, b.Name))
		}
	}
	left, _ := filepath.Glob(filepath.Join(dir, "writing-*.tmp"))
	for _, p := range left {
		if i, err := os.Lstat(p); err == nil && i.Mode().IsRegular() && time.Since(i.ModTime()) > 24*time.Hour { // 다른 창이 지금 쓰고 있는 것일 수 있다
			_ = os.Remove(p)
		}
	}
}

// 새것부터
func listBackups(dir string) []backupInfo {
	out := []backupInfo{}
	files, _ := os.ReadDir(dir)
	for _, f := range files {
		if i, err := f.Info(); err == nil && i.Mode().IsRegular() && backupName.MatchString(f.Name()) {
			out = append(out, backupInfo{f.Name(), i.ModTime().UTC().Format("2006-01-02T15:04:05.000Z"), i.Size()})
		}
	}
	sort.Slice(out, func(a, b int) bool { return out[a].Name > out[b].Name })
	return out
}

func readBackup(dir, name string) (*opened, error) {
	if !backupName.MatchString(name) {
		return nil, errors.New("백업이 아닌 이름입니다.")
	}
	p := filepath.Join(dir, name)
	if i, err := os.Lstat(p); err != nil || !i.Mode().IsRegular() || i.Size() > backupMax {
		return nil, errors.New("읽을 수 없는 백업입니다.")
	}
	b, err := os.ReadFile(p)
	if err != nil {
		return nil, err
	}
	return &opened{name, string(b)}, nil
}
