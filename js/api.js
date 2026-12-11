'use strict';

// Open-Meteo Hava Kalitesi API'si: ücretsiz, anahtar gerektirmez.
// Veriler Copernicus Atmosfer İzleme Servisi (CAMS) modelinden gelir.
const API_ADRESI = 'https://air-quality-api.open-meteo.com/v1/air-quality';
const SAAT_DILIMI = 'Europe%2FIstanbul';

function adresOlustur(parametreler) {
  const sorgu = Object.entries(parametreler).map(([k, v]) => `${k}=${v}`).join('&');
  return `${API_ADRESI}?${sorgu}`;
}

async function jsonGetir(adres) {
  const yanit = await fetch(adres);
  if (!yanit.ok) {
    let neden = '';
    try { neden = (await yanit.json()).reason || ''; } catch { /* yoksay */ }
    throw new Error(neden || `Sunucu hatası (HTTP ${yanit.status})`);
  }
  return yanit.json();
}

// 81 ilin anlık değerleri ve 5 günlük saatlik endeksi tek istekte.
async function turkiyeGetir() {
  const anlik = ['european_aqi', ...KIRLETICI_ANAHTARLARI, ...ENDEKS_KIRLETICILERI.map(altEndeks)];
  const veri = await jsonGetir(adresOlustur({
    latitude: ILLER.map(i => i.lat).join(','),
    longitude: ILLER.map(i => i.lon).join(','),
    current: anlik.join(','),
    hourly: 'european_aqi',
    forecast_days: 5,
    timezone: SAAT_DILIMI,
  }));
  const liste = Array.isArray(veri) ? veri : [veri];

  return liste.map((x, i) => {
    const bugun = x.current.time.slice(0, 10);
    const bugunDegerleri = x.hourly.time
      .map((z, j) => (z.startsWith(bugun) ? x.hourly.european_aqi[j] : null));
    return {
      il: ILLER[i],
      simdi: x.current,
      saatler: x.hourly.time,
      aqi: x.hourly.european_aqi,
      bugunMax: enBuyuk(bugunDegerleri),
      bugunOrt: ortalama(bugunDegerleri),
    };
  });
}

// 81 ilin 5 günlük saatlik rüzgârı (hız km/sa, geldiği yön derece). Hava tahmini API'sinden.
async function ruzgarGetir() {
  const veri = await jsonGetir('https://api.open-meteo.com/v1/forecast?' + [
    `latitude=${ILLER.map(i => i.lat).join(',')}`,
    `longitude=${ILLER.map(i => i.lon).join(',')}`,
    'hourly=wind_speed_10m,wind_direction_10m',
    'forecast_days=5',
    `timezone=${SAAT_DILIMI}`,
  ].join('&'));
  const liste = Array.isArray(veri) ? veri : [veri];
  // Zamanı anahtar yaparak hava kalitesi saatleriyle eşleştirilebilir hale getir.
  const zamanIndeks = new Map(liste[0].hourly.time.map((z, i) => [z, i]));
  return {
    zamanIndeks,
    iller: liste.map((x, i) => ({ il: ILLER[i], hiz: x.hourly.wind_speed_10m, yon: x.hourly.wind_direction_10m })),
  };
}

const detayOnbellegi = new Map();
const ONBELLEK_SURESI = 10 * 60 * 1000;

// Tek bir il için tüm kirleticilerin 5 günlük saatlik verisi.
async function ilDetayGetir(il, zorla = false) {
  const kayit = detayOnbellegi.get(il.plaka);
  if (!zorla && kayit && Date.now() - kayit.zaman < ONBELLEK_SURESI) return kayit.veri;

  const alanlar = ['european_aqi', ...KIRLETICI_ANAHTARLARI, ...ENDEKS_KIRLETICILERI.map(altEndeks), 'dust'];
  const x = await jsonGetir(adresOlustur({
    latitude: il.lat,
    longitude: il.lon,
    current: alanlar.join(','),
    hourly: alanlar.join(','),
    forecast_days: 5,
    timezone: SAAT_DILIMI,
  }));

  const veri = { il, simdi: x.current, saatlik: x.hourly };
  detayOnbellegi.set(il.plaka, { zaman: Date.now(), veri });
  return veri;
}
