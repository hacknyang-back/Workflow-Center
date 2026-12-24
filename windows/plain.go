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

func sameKey(a, b string) bool { return b != "" && subtle.ConstantTimeCompare([]byte(a), []byte(b)) == 1 }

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
	backupKeep = 7
	backupMax  = 64 << 20
	backupPart = 1 << 19
)

var backupName = regexp.MustCompile(`^backup-\d{8}\.hnback$`)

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
	_, err = f.WriteString(text)
	if e := f.Sync(); err == nil {
		err = e
	}
	if e := f.Close(); err == nil {
		err = e
	}
	if err != nil {
		return err
	}
	if err := os.Rename(f.Name(), filepath.Join(dir, "backup-"+now.Format("20060102")+".hnback")); err != nil {
		return err
	}
	if l := listBackups(dir); len(l) > backupKeep {
		for _, b := range l[backupKeep:] {
			_ = os.Remove(filepath.Join(dir, b.Name))
		}
	}
	return nil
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
