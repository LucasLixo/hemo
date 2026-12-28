// Decides whether a link becomes a player.
// `web` tells whether the app is served over http(s): otherwise YouTube refuses the player (error 153).
function mediaKind(href, web = true) {
  let url;
  try {
    url = new URL(href);
  } catch (error) {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  if (/\.(mp4|webm|ogv|mov|m4v)$/i.test(url.pathname)) return 'video';
  if (/\.(mp3|ogg|oga|wav|m4a|aac|flac|opus)$/i.test(url.pathname)) return 'audio';
  const youtube = web && /^(www\.)?youtube(-nocookie)?\.com$/.test(url.hostname) && url.pathname.startsWith('/embed/');
  const vimeo = url.hostname === 'player.vimeo.com' && url.pathname.startsWith('/video/');
  const blogger = url.hostname === 'www.blogger.com' && url.pathname === '/video.g';
  return youtube || vimeo || blogger ? 'iframe' : null;
}
if (typeof module !== 'undefined') module.exports = { mediaKind };
