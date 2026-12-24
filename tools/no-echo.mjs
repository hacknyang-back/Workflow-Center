// go-webview2 는 화면이 프로그램에 보낸 말을 그대로 화면에 한 번 더 돌려준다(pkg/edge/chromium.go 의 MessageReceived).
// 우리 말에는 통로의 열쇠가 들어 있으니 돌려주는 곳을 뺀다. 부품이 바뀌어 그 자리를 못 찾으면, 고치지 못한 채 만들지 않고 멈춘다.
const ECHO = '\t_, _, _ = sender.vtbl.PostWebMessageAsString.Call(\n\t\tuintptr(unsafe.Pointer(sender)),\n\t\tuintptr(unsafe.Pointer(message)),\n\t)\n';
export function noEcho(go) {
  const cut = go.split(ECHO); if (cut.length !== 2 || cut.join('').includes('PostWebMessageAs')) throw new Error('go-webview2 가 바뀌었습니다. 화면에 말을 되돌려 보내는 곳을 다시 찾아 tools/no-echo.mjs 를 고쳐 주세요.');
  return cut.join('');
}
