// Drives the running app through the WebView2 DevTools port: opens a page and checks its text.
const expression = `open('https://example.com', undefined, tab, true).then(() => ({
  url: tab.page && tab.page.url,
  status: tab.status,
  text: tab.page && tab.page.markdown.slice(0, 80),
}))`;
const request = { id: 1, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } };

fetch('http://127.0.0.1:9333/json')
  .then((response) => response.json())
  .then((pages) => {
    const socket = new WebSocket(pages.find((page) => page.type === 'page').webSocketDebuggerUrl);
    socket.addEventListener('open', () => socket.send(JSON.stringify(request)));
    socket.addEventListener('message', (message) => {
      const reply = JSON.parse(message.data);
      if (reply.id !== 1) return;
      socket.close();
      console.log(JSON.stringify(reply.result));
      const value = reply.result.result && reply.result.result.value;
      if (!value || value.url !== 'https://example.com/') process.exit(1);
    });
  });
