//go:build windows

// 화면(guide.html)을 창 하나에 띄우는 얇은 껍데기. 서버도 네트워크도 쓰지 않는다.
package main

import (
	"encoding/json"
	"fmt"
	"io"
	"log"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"time"
	"unsafe"

	webview2 "github.com/jchv/go-webview2"
	"github.com/jchv/go-webview2/webviewloader"
	"golang.org/x/sys/windows"
)

var (
	user32   = windows.NewLazySystemDLL("user32.dll")
	comdlg32 = windows.NewLazySystemDLL("comdlg32.dll")
	ole32    = windows.NewLazySystemDLL("ole32.dll")
)

func u16(s string) *uint16 {
	p, _ := windows.UTF16PtrFromString(strings.ReplaceAll(s, "\x00", " "))
	return p
}

func say(hwnd uintptr, text string) {
	user32.NewProc("MessageBoxW").Call(hwnd, uintptr(unsafe.Pointer(u16(text))), uintptr(unsafe.Pointer(u16(title))), 0x40)
}

// 이름이 바뀌어도 만든 절차가 남도록 폴더 이름은 제품 이름과 따로 둔다.
func dataDir() (string, error) {
	base, err := os.UserCacheDir() // %LocalAppData%
	if err != nil {
		return "", err
	}
	d := filepath.Join(base, "HackNyang", "hnflow")
	return d, os.MkdirAll(d, 0o700)
}

func readOpened(args []string) (*opened, error) {
	if len(args) == 0 {
		return nil, nil
	}
	f, err := os.Open(args[0])
	if err != nil {
		return nil, fmt.Errorf("파일을 열 수 없습니다.\n%s", args[0])
	}
	defer f.Close()
	const max = 60e6 // 화면에서 열고 내보내는 한도(app.js 의 OPEN)와 같다
	var b strings.Builder
	if info, e := f.Stat(); e == nil && info.Size() > 0 && info.Size() <= max {
		b.Grow(int(info.Size()))
	}
	_, err = io.Copy(&b, io.LimitReader(f, max+1))
	if err != nil || b.Len() > max {
		return nil, fmt.Errorf("파일을 읽을 수 없습니다. 60MB까지 열 수 있습니다.\n%s", args[0])
	}
	return &opened{filepath.Base(args[0]), strings.TrimPrefix(b.String(), "\ufeff")}, nil
}

type openFileName struct {
	size                      uint32
	owner, instance           uintptr
	filter, customFilter      *uint16
	maxCustom, filterIndex    uint32
	file                      *uint16
	maxFile                   uint32
	fileTitle                 *uint16
	maxFileTitle              uint32
	initialDir, title         *uint16
	flags                     uint32
	fileOffset, fileExtension uint16
	defExt                    *uint16
	custData, hook            uintptr
	template                  *uint16
	reserved                  unsafe.Pointer
	reserved2, flagsEx        uint32
}

// 흐름과 표처럼 글로 된 파일은 저장할 곳을 늘 사람이 고른다(그림과 첨부는 WebView2 가 내려받기 폴더에 둔다).
// 그만두면 빈 글, 창을 띄우지 못했으면 까닭을 돌려준다.
func askSave(hwnd uintptr, name string) (string, error) {
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()
	if r, _, _ := ole32.NewProc("CoInitializeEx").Call(0, 2); int32(r) >= 0 {
		defer ole32.NewProc("CoUninitialize").Call()
	}
	ext := filepath.Ext(name)
	filter, _ := windows.UTF16FromString(kinds[ext] + " (*" + ext + ")")
	pat, _ := windows.UTF16FromString("*" + ext)
	filter = append(append(filter, pat...), 0)
	buf := make([]uint16, 32768)
	n, _ := windows.UTF16FromString(name)
	copy(buf, n)
	o := openFileName{owner: hwnd, filter: &filter[0], file: &buf[0], maxFile: uint32(len(buf)), defExt: u16(ext[1:]), flags: 0x2 | 0x4 | 0x8 | 0x800 | 0x80000}
	o.size = uint32(unsafe.Sizeof(o))
	for {
		if r, _, _ := comdlg32.NewProc("GetSaveFileNameW").Call(uintptr(unsafe.Pointer(&o))); r == 0 {
			if why, _, _ := comdlg32.NewProc("CommDlgExtendedError").Call(); why != 0 {
				return "", fmt.Errorf("저장 창을 띄우지 못했습니다(%#x).", why)
			}
			return "", nil
		}
		path, ask := finalPath(windows.UTF16ToString(buf), ext)
		if !ask {
			return path, nil
		}
		if r, _, _ := user32.NewProc("MessageBoxW").Call(hwnd, uintptr(unsafe.Pointer(u16(filepath.Base(path)+"이(가) 이미 있습니다.\n바꾸시겠습니까?"))), uintptr(unsafe.Pointer(u16(title))), 0x4|0x30|0x100); r == 6 {
			return path, nil
		}
	}
}

// 스스로 확인할 때는 창을 누를 사람이 없으니 보고서 옆에 저장한다
func saveBeside(report string) func(uintptr, string) (string, error) {
	return func(_ uintptr, name string) (string, error) {
		return strings.TrimSuffix(report, ".json") + "-saved" + filepath.Ext(name), nil
	}
}

func openLink(raw string) bool {
	u, ok := webLink(raw)
	return ok && windows.ShellExecute(0, u16("open"), u16(u), nil, nil, windows.SW_SHOWNORMAL) == nil
}

func windowSize() (uint, uint) {
	dpi := uintptr(96)
	if p := user32.NewProc("GetDpiForSystem"); p.Find() == nil {
		dpi, _, _ = p.Call()
	}
	m := user32.NewProc("GetSystemMetrics")
	sw, _, _ := m.Call(0)
	sh, _, _ := m.Call(1)
	return min(uint(1360*dpi/96), uint(sw*94/100)), min(uint(880*dpi/96), uint(sh*88/100))
}

func main() {
	// 문서가 든 폴더나 프로그램 옆에 누가 넣어 둔 DLL 을 싣지 않는다. go-webview2 는 WebView2Loader.dll 을 이름만으로 찾고,
	// 없으면 안에 든 것을 쓴다. 다른 무엇보다 먼저 찾는 곳을 System32 하나로 줄인다.
	if err := windows.SetDefaultDllDirectories(windows.LOAD_LIBRARY_SEARCH_SYSTEM32); err != nil {
		os.Exit(1)
	}
	runtime.LockOSThread()
	args, report, pick := os.Args[1:], "", askSave
	if len(args) >= 2 && args[0] == "--selftest" { // 진짜 Windows 에서 화면이 뜨고 열리고 저장되는지 스스로 확인한다
		report, args = args[1], args[2:]
		pick = saveBeside(report)
	}
	dir, err := dataDir()
	if err != nil {
		say(0, "저장할 폴더를 만들 수 없습니다.\n"+err.Error())
		os.Exit(1)
	}
	if f, err := os.Create(filepath.Join(dir, "log.txt")); err == nil {
		log.SetOutput(f)
	}
	op, err := readOpened(args)
	if err != nil {
		say(0, err.Error())
	}
	index := filepath.Join(dir, "guide.html")
	ver, verr := webviewloader.GetInstalledVersion()
	log.Printf("WebView2 %q %v", ver, verr)
	if verr != nil || ver == "" {
		// 오래된 Windows 10 처럼 WebView2 가 없으면 같은 화면을 기본 브라우저로 연다
		if err := os.WriteFile(index, []byte(pageWith(page, op)), 0o600); err != nil {
			say(0, "화면을 준비하지 못했습니다.\n"+err.Error())
			os.Exit(1)
		}
		if report != "" {
			_ = os.WriteFile(report, []byte(`{"webview2":false}`), 0o600)
			os.Exit(3)
		}
		if err := windows.ShellExecute(0, u16("open"), u16(index), nil, nil, windows.SW_SHOWNORMAL); err != nil {
			say(0, "브라우저를 열지 못했습니다. 이 파일을 브라우저로 열어 주세요.\n"+index)
		}
		return
	}
	if old, err := os.ReadFile(index); err != nil || string(old) != page {
		if err := os.WriteFile(index, []byte(page), 0o600); err != nil {
			say(0, "화면을 준비하지 못했습니다.\n"+err.Error())
			os.Exit(1)
		}
	}
	width, height := windowSize()
	w := webview2.NewWithOptions(webview2.WebViewOptions{AutoFocus: true, DataPath: filepath.Join(dir, "webview"), WindowOptions: webview2.WindowOptions{Title: title, Width: width, Height: height, IconId: 1, Center: true}})
	if w == nil {
		say(0, "창을 열지 못했습니다. Microsoft Edge WebView2 런타임을 다시 설치해 주세요.")
		os.Exit(1)
	}
	hwnd := uintptr(w.Window())
	// 저장 창은 따로 띄운다. 화면이 보낸 신호를 처리하는 도중에 창을 열면 WebView2 가 멈출 수 있다.
	key := newKey()
	var saving sync.WaitGroup // 적고 있는 저장. 창을 닫아도 다 적은 뒤에 끝낸다
	save := func(k string, id int, name, text string) {
		if !sameKey(k, key) {
			return
		}
		saving.Add(1)
		go func() {
			defer saving.Done()
			res := map[string]string{}
			if clean, ok := safeName(name); !ok {
				res["error"] = "저장할 수 없는 파일 이름입니다."
			} else if p, err := pick(hwnd, clean); err != nil {
				res["error"] = err.Error()
			} else if p != "" {
				if err := saveText(p, text); err != nil {
					res["error"] = err.Error()
				}
				res["path"] = p
			}
			b, _ := json.Marshal(res)
			w.Dispatch(func() { w.Eval(fmt.Sprintf("self._hnDone(%d,%s)", id, b)) })
		}()
	}
	must(w.Bind("_hnSave", save))
	must(w.Bind("_hnOpenLink", func(k, raw string) bool { return sameKey(k, key) && openLink(raw) }))
	parts := split(op, 1<<19)
	must(w.Bind("_hnPart", func(k string, i int) string {
		if !sameKey(k, key) || i < 0 || i >= len(parts) {
			return ""
		}
		return parts[i]
	}))
	// 자동 백업은 사람에게 묻지 않고 적으므로, 자리와 이름을 화면이 정하지 못하게 한다
	backups := filepath.Join(dir, "backup")
	var reading *opened
	var pieces []string
	backup := func(k, text string) string {
		if !sameKey(k, key) {
			return "허락되지 않은 부름입니다."
		}
		if err := writeBackup(backups, text, time.Now()); err != nil {
			log.Print("백업: ", err)
			return err.Error()
		}
		return ""
	}
	must(w.Bind("_hnBackup", backup))
	var incoming transfer
	must(w.Bind("_hnPiece", func(k string, id, part, size int, text string) bool {
		return sameKey(k, key) && incoming.put(id, part, size, text)
	}))
	must(w.Bind("_hnFinish", func(k string, id int, name string, auto bool) string {
		if !sameKey(k, key) {
			return "허락되지 않은 부름입니다."
		}
		text, ok := incoming.take(id)
		if !ok {
			return "전송을 끝내지 못했습니다."
		}
		if auto {
			return backup(k, text)
		}
		save(k, id, name, text)
		return ""
	}))
	must(w.Bind("_hnBackups", func(k string) []backupInfo {
		if !sameKey(k, key) {
			return nil
		}
		return listBackups(backups)
	}))
	must(w.Bind("_hnBackupPart", func(k, name string, i int) string {
		if !sameKey(k, key) {
			return ""
		}
		if i == 0 || reading == nil || reading.Name != name {
			reading, pieces = nil, nil
			o, err := readBackup(backups, name)
			if err != nil {
				return ""
			}
			reading, pieces = o, split(o, backupPart)
		}
		if i < 0 || i >= len(pieces) {
			reading, pieces = nil, nil
			return ""
		}
		return pieces[i]
	}))
	w.Init(bridgeWith(bridge, key, fileURL(index), openedInParts(op, len(parts))))
	if report != "" {
		must(w.Bind("_hnLog", func(s string) { log.Print(s) }))
		must(w.Bind("_hnReport", func(s string) {
			_ = os.WriteFile(report, []byte(s), 0o600)
			w.Terminate()
		}))
		w.Init(selftest)
		time.AfterFunc(120*time.Second, func() { os.Exit(4) })
	}
	w.SetSize(420, 520, webview2.HintMin)
	w.Navigate(fileURL(index))
	w.Run()
	saving.Wait()
}

func must(err error) {
	if err != nil {
		log.Fatal(err)
	}
}
