
import https from 'node:https';
import http from 'node:http';
import dns from 'node:dns/promises';
import net from 'node:net';

const NORMAL_SHORTENERS = new Set([
  'bit.ly',
  't.co',
  'tinyurl.com',
  'is.gd',
  'v.gd',
  'cl.gy',
  'goo.gl',
  'rebrand.ly',
  'tiny.cc',
  't.ly',
  'shorter.me'
]);

const AD_LINK_HOSTS = new Set([
  'linkvertise.com',
  'loot-link.com',
  'lootdest.org',
  'work.ink',
  'workink.net',
  'link-to.net',
  'link-hub.net',
  'ouo.io',
  'ouo.press'
]);

type Result = {
  ok: boolean;
  source: string;
  destination?: string;
  hops?: number;
  message: string;
  kind?: 'shortlink' | 'ad-link' | 'direct';
};

function isPublicAddress(address: string): boolean {
  const family = net.isIP(address);

  if (family === 4) {
    const p = address.split('.').map(Number);

    return !(
      p[0] === 0 ||
      p[0] === 10 ||
      p[0] === 127 ||
      p[0] >= 224 ||
      (p[0] === 169 && p[1] === 254) ||
      (p[0] === 172 && p[1] >= 16 && p[1] <= 31) ||
      (p[0] === 192 && p[1] === 168) ||
      (p[0] === 100 && p[1] >= 64 && p[1] <= 127)
    );
  }

  if (family === 6) {
    const a = address.toLowerCase();

    return (
      a.startsWith('2') ||
      a.startsWith('3')
    );
  }

  return false;
}

async function requestOnce(
  url: URL,
  method: 'HEAD' | 'GET'
): Promise<{ status: number; location?: string }> {
  const records = await dns.lookup(url.hostname, {
    all: true,
    verbatim: true
  });

  if (
    !records.length ||
    records.some(record => !isPublicAddress(record.address))
  ) {
    throw new Error('Güvenlik nedeniyle bu adrese istek gönderilemiyor.');
  }

  const transport = url.protocol === 'https:' ? https : http;

  return new Promise((resolve, reject) => {
    let settled = false;

    const finish = (
      error?: Error,
      result?: { status: number; location?: string }
    ) => {
      if (settled) return;
      settled = true;

      if (error) reject(error);
      else if (result) resolve(result);
    };

    const req = transport.request(
      url,
      {
        method,
        timeout: 9000,
        headers: {
          'User-Agent': 'LinkDrop/0.1',
          'Accept': '*/*',
          ...(method === 'GET' ? { 'Range': 'bytes=0-0' } : {})
        },
        lookup: ((
          _hostname: string,
          options: any,
          callback: (...args: any[]) => void
        ) => {
          if (options?.all) {
            callback(
              null,
              records.map(record => ({
                address: record.address,
                family: record.family
              }))
            );
          } else {
            callback(
              null,
              records[0].address,
              records[0].family
            );
          }
        }) as any
      },
      response => {
        const result = {
          status: response.statusCode || 0,
          location: response.headers.location
        };

        finish(undefined, result);

        if (method === 'GET') {
          response.destroy();
        } else {
          response.resume();
        }
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error('Bağlantı zaman aşımına uğradı.'));
    });

    req.on('error', error => {
      finish(error);
    });

    req.end();
  });
}

export async function resolveLink(raw: string): Promise<Result> {
  let current: URL;

  try {
    current = new URL(raw.trim());
  } catch {
    return {
      ok: false,
      source: raw,
      message: 'Geçerli bir bağlantı gir.'
    };
  }

  if (!['http:', 'https:'].includes(current.protocol)) {
    return {
      ok: false,
      source: raw,
      message: 'Yalnızca HTTP ve HTTPS bağlantıları destekleniyor.'
    };
  }

  if (current.username || current.password) {
    return {
      ok: false,
      source: raw,
      message: 'Kullanıcı adı veya parola içeren bağlantılar kabul edilmiyor.'
    };
  }

  const host = current.hostname.toLowerCase().replace(/^www\./, '');

  if (AD_LINK_HOSTS.has(host)) {
    return {
      ok: false,
      source: raw,
      kind: 'ad-link',
      message: 'Bu reklam / görev bağlantısı için henüz izinli bir entegrasyon yok.'
    };
  }

  if (!NORMAL_SHORTENERS.has(host)) {
    return {
      ok: true,
      source: raw,
      destination: current.toString(),
      hops: 0,
      kind: 'direct',
      message: 'Bu bağlantı tanınan kısa bağlantı servislerinden biri değil.'
    };
  }

  try {
    for (let hops = 0; hops < 8; hops++) {
      let response = await requestOnce(current, 'HEAD');

      if (response.status === 405 || response.status === 501) {
        response = await requestOnce(current, 'GET');
      }

      if (
        [301, 302, 303, 307, 308].includes(response.status) &&
        response.location
      ) {
        const next = new URL(response.location, current);

        if (
          !['http:', 'https:'].includes(next.protocol) ||
          next.username ||
          next.password
        ) {
          throw new Error('Güvenli olmayan yönlendirme engellendi.');
        }

        current = next;
        continue;
      }

      return {
        ok: true,
        source: raw,
        destination: current.toString(),
        hops,
        kind: 'shortlink',
        message: 'Bağlantı çözümlendi.'
      };
    }

    return {
      ok: false,
      source: raw,
      message: 'Yönlendirme sınırına ulaşıldı.'
    };
  } catch (error) {
    return {
      ok: false,
      source: raw,
      message: error instanceof Error
        ? error.message
        : 'Bilinmeyen bir bağlantı hatası oluştu.'
    };
  }
}
