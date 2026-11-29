// Pages can serve a complete static MP4 for a byte-range request. Native video
// controls need a partial response to seek before playback reaches that point.
export async function onRequestGet({ request, next }) {
  const asset = await next();
  if (asset.status !== 200) return asset;

  const headers = new Headers(asset.headers);
  headers.set('Accept-Ranges', 'bytes');
  const range = /^bytes=(\d*)-(\d*)$/i.exec(request.headers.get('Range') || '');
  const validator = request.headers.get('If-Range');
  if (!range || (!range[1] && !range[2]) ||
      (validator && validator !== headers.get('ETag') && validator !== headers.get('Last-Modified'))) {
    return new Response(asset.body, { headers });
  }

  const file = await asset.blob();
  const start = range[1] ? Number(range[1]) : Math.max(0, file.size - Number(range[2]));
  const end = range[1] && range[2] ? Math.min(file.size - 1, Number(range[2])) : file.size - 1;
  headers.delete('Content-Encoding');
  if (start > end || start >= file.size) {
    headers.set('Content-Range', 'bytes */' + file.size);
    headers.set('Content-Length', '0');
    return new Response(null, { status: 416, headers });
  }

  headers.set('Content-Range', 'bytes ' + start + '-' + end + '/' + file.size);
  headers.set('Content-Length', String(end - start + 1));
  return new Response(file.slice(start, end + 1), { status: 206, headers });
}
