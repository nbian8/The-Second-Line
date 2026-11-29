const endpoint = 'https://second-line-live.stormylotus11.chatgpt.site/room';
const prefix = 'second-line-archive:';
const day = 86400000;

export function rememberArchive(archive) {
  if (!archive?.code) return;
  const slot = prefix + archive.code;
  if (archive.status === 'discarded') localStorage.removeItem(slot);
  else if (['pending', 'saved'].includes(archive.status)) {
    localStorage.setItem(slot, JSON.stringify(archive));
  }
}

export function listArchives() {
  const rows = [];
  for (const slot of Object.keys(localStorage).filter(k => k.startsWith(prefix))) {
    let row;
    try { row = JSON.parse(localStorage.getItem(slot)); } catch { continue; }
    if (!row || !['pending', 'saved'].includes(row.status)) continue;
    if (row.status === 'pending' && (row.expires || row.end + day) <= Date.now()) {
      localStorage.removeItem(slot);
    } else {
      rows.push(row);
    }
  }
  return rows.sort((a, b) => b.end - a.end);
}

export async function requestArchive(code, op, extra = {}) {
  const token = JSON.parse(localStorage.getItem('second-line-key-' + code) || 'null');
  if (!token) throw Error('請在曾管理這個房間的瀏覽器開啟，或匯入已下載的回放。');
  const request = {code, token, op, ...extra};
  const res = await fetch(endpoint, {
    method: 'POST', headers: {'Content-Type':'application/json'},
    body: JSON.stringify(request), signal: AbortSignal.timeout(20000)
  });
  const body = await res.json();
  if (!res.ok) {
    if (res.status === 404) localStorage.removeItem(prefix + code);
    throw Error(body.error || '無法連接回放服務，請重試。');
  }
  if (body.archive) rememberArchive(body.archive);
  return body;
}

export async function readReplay(code) {
  if (!/^[A-F0-9]{8}$/.test(code)) throw Error('請選擇一局回放。');
  let cursor = 0;
  let archive;
  const frames = [];
  do {
    const page = await requestArchive(code, 'replayPage', {cursor});
    archive = page.archive;
    if (!Array.isArray(page.frames) || !archive) throw Error('回放資料未能載入。');
    for (const frame of page.frames) frames.push(frame);
    if (page.nextCursor != null && !(page.nextCursor > cursor)) throw Error('回放分頁讀取失敗，請重試。');
    cursor = page.nextCursor;
  } while (cursor != null);
  return {format:'second-line-replay-v1', archive, frames};
}
