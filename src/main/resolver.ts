import https from 'node:https';
import http from 'node:http';
import dns from 'node:dns/promises';
import net from 'node:net';

const NORMAL_SHORTENERS = new Set([
  'bit.ly', 't.co', 'tinyurl.com', 'is.gd', 'v.gd', 'cl.gy', 'goo.gl', 'rebrand.ly', 'tiny.cc', 't.ly', 'shorter.me'
]);
const AD_LINK_HOSTS = new Set(['linkvertise.com', 'loot-link.com', 'lootdest.org', 'work.ink', 'workink.net', 'link-to.net', 'link-hub.net']);

type Result = { ok: boolean; source: string; destination?: string; hops?: number; message: string; kind?: 'shortlink' | 'ad-link' | 'direct' };

function isPublicAddress(address: string): boolean {
  const family = net.isIP(address);
  if (family === 4) {
    const p = address.split('.').map(Number);
    return !(p[0] === 0 || p[0] === 10 || p[0] === 127 || p[0] >= 224 ||
      (p[0] === 169 && p[1] === 254) || (p[0] === 172 && p[1] >= 16 && p[1] <= 31) ||
      (p[0] === 192 && p[1] === 168) || (p[0] === 100 && p[1] >= 64 && p[1] <= 127));
  }
  if (family === 6) {
    const a = address.toLowerCase();
    return a === '::1' ? false : !(a === '::' || a.startsWith('fc') || a.startsWith('fd') || a.startsWith('fe8') || a.startsWith('fe9') || a.startsWith('fea') || a.startsWith('feb') || a.startsWith('::ffff:127.') || a.startsWith('::ffff:10.') || a.startsWith('::ffff:192.168.'));
  }
  return false;
}

async function requestOnce(url: URL): Promise<{ status: number; location?: string }> {
  const records = await dns.lookup(url.hostname, { all: true, verbatim: true });
  if (!records.length || records.some(r => !isPublicAddress(r.address))) throw new Error('Güvenlik nedeniyle yerel veya özel ağ adreslerine istek gönderilemez.');
  const transport = url.protocol === 'https:' ? https : http;
  return new Promise((resolve, reject) => {
    const req = transport.request(url, { method: 'HEAD', timeout: 9000, headers: { 'User-Agent': 'LinkDrop/0.1', 'Accept': '*/*' }, lookup: (_hostname: string, _options: unknown, callback: (err: NodeJS.ErrnoException | null, address: string, family: number) => void) => callback(null, records[0].address, records[0].family) }, res => {
      resolve({ status: res.statusCode || 0, location: res.headers.location }); res.resume();
    });
    req.on('timeout', () => req.destroy(new Error('Bağlantı zaman aşımına uğradı.')));
    req.on('error', reject); req.end();
  });
}

export async function resolveLink(raw: string): Promise<Result> {
  let current: URL;
  try { current = new URL(raw.trim()); } catch { return { ok: false, source: raw, message: 'Geçerli bir bağlantı gir. Örnek: https://bit.ly/...' }; }
  if (!['http:', 'https:'].includes(current.protocol)) return { ok: false, source: raw, message: 'Yalnızca HTTP ve HTTPS bağlantıları destekleniyor.' };
  if (current.username || current.password) return { ok: false, source: raw, message: 'Kullanıcı adı veya parola içeren bağlantılar kabul edilmiyor.' };
  const host = current.hostname.toLowerCase().replace(/^www\./, '');
  if (AD_LINK_HOSTS.has(host)) return { ok: false, source: raw, kind: 'ad-link', message: 'Bu reklam / görev kilidi için henüz doğrulanmış bir entegrasyon yok. CAPTCHA, giriş veya erişim kontrollerini aşmaya çalışmıyoruz.' };
  if (!NORMAL_SHORTENERS.has(host)) return { ok: true, source: raw, destination: current.toString(), hops: 0, kind: 'direct', message: 'Bu bağlantı bilinen kısa bağlantı servislerinden biri değil. Adresi olduğu gibi bırakıyoruz.' };

  for (let hops = 0; hops < 8; hops++) {
    const response = await requestOnce(current);
    if ([301, 302, 303, 307, 308].includes(response.status) && response.location) {
      const next = new URL(response.location, current);
      if (!['http:', 'https:'].includes(next.protocol) || next.username || next.password) throw new Error('Güvenli olmayan yönlendirme engellendi.');
      current = next;
      continue;
    }
    if (response.status === 405 || response.status === 501) return { ok: false, source: raw, hops, kind: 'shortlink', message: 'Bu servis HEAD isteğini desteklemiyor. GET tabanlı güvenli çözümleme henüz etkin değil.' };
    return { ok: true, source: raw, destination: current.toString(), hops, kind: 'shortlink', message: 'Bağlantı çözümlendi.' };
  }
  return { ok: false, source: raw, message: 'Yönlendirme sınırına ulaşıldı (8 adım).' };
}
