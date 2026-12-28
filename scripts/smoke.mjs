// Drives the running app through the WebView2 DevTools port: opens a page and checks its text.
const pages = await (await fetch('http://127.0.0.1:9333/json')).json();
const socket = new WebSocket(pages.find((page) => page.type === 'page').webSocketDebuggerUrl);
await new Promise((resolve) => socket.addEventListener('open', resolve));
const expression = `(async () => {
  await open('https://example.com', undefined, tab, true);
  return { url: tab.page?.url, status: tab.status, text: tab.page?.markdown.slice(0, 80) };
})()`;
socket.send(
  JSON.stringify({
    id: 1,
    method: 'Runtime.evaluate',
    params: { expression, awaitPromise: true, returnByValue: true },
  }),
);
const reply = await new Promise((resolve) =>
  socket.addEventListener('message', (m) => {
    const data = JSON.parse(m.data);
    if (data.id === 1) resolve(data.result);
  }),
);
socket.close();
console.log(JSON.stringify(reply));
if (reply.result?.value?.url !== 'https://example.com/') process.exit(1);
