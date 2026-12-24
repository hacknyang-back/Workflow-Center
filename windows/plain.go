package main

import (
	"encoding/json"
	"net/url"
	"path/filepath"
	"strings"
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
	if err != nil || (u.Scheme != "https" && u.Scheme != "http") || u.Host == "" || u.User != nil || len(raw) > 2000 {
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

// WebView2 가 없을 때 기본 브라우저로 여는 화면
func pageWith(page string, o *opened) string {
	if o == nil {
		return page
	}
	return strings.Replace(page, `<div id="app"></div>`, `<div id="app"></div>`+"\n"+`<script type="application/json" id="opened">`+openedJSON(o)+`</script>`, 1)
}
