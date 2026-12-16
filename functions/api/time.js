// functions/api/time.js — Cloudflare Pages Function for Internet Clock Sync

async function fetchJsonWithTimeout(url, timeoutMs = 1800) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!resp.ok) return null;
    return await resp.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function onRequestGet() {
  const endpoints = [
    {
      name: 'timeapi.io',
      url: 'https://timeapi.io/api/time/current/zone?timeZone=Asia/Ho_Chi_Minh',
      extractEpoch: (data) => {
        if (data?.dateTime) {
          const hasTz = /[zZ]|[+-]\d{2}:\d{2}$/.test(data.dateTime);
          const ms = Date.parse(hasTz ? data.dateTime : `${data.dateTime}+07:00`);
          if (Number.isFinite(ms)) return ms;
        }
        return null;
      },
    },
    {
      name: 'worldtimeapi.org',
      url: 'https://worldtimeapi.org/api/ip',
      extractEpoch: (data) =>
        Number.isFinite(Number(data?.unixtime)) ? Number(data.unixtime) * 1000 : null,
    },
  ];

  let epochMs = null;
  let source = 'edge-clock';
  for (const ep of endpoints) {
    const json = await fetchJsonWithTimeout(ep.url, 1800);
    const parsed = json ? ep.extractEpoch(json) : null;
    if (Number.isFinite(parsed)) {
      epochMs = parsed;
      source = ep.name;
      break;
    }
  }

  if (!Number.isFinite(epochMs)) {
    epochMs = Date.now();
    source = 'edge-clock';
  }

  return new Response(
    JSON.stringify({
      ok: true,
      epochMs,
      iso: new Date(epochMs).toISOString(),
      source,
    }),
    {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    }
  );
}
