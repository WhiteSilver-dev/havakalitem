'use strict';

// Avrupa Hava Kalitesi Endeksi (EAQI) seviyeleri. Renkler Avrupa Çevre Ajansı skalasından.
const SEVIYELER = [
  { sinir: 20,       ad: 'İyi',        renk: '#50f0e6', yazi: '#053b37', emoji: '😊' },
  { sinir: 40,       ad: 'Makul',      renk: '#50ccaa', yazi: '#04352a', emoji: '🙂' },
  { sinir: 60,       ad: 'Orta',       renk: '#f0e641', yazi: '#3a3500', emoji: '😐' },
  { sinir: 80,       ad: 'Kötü',       renk: '#ff5050', yazi: '#ffffff', emoji: '😷' },
  { sinir: 100,      ad: 'Çok Kötü',   renk: '#960032', yazi: '#ffffff', emoji: '🤢' },
  { sinir: Infinity, ad: 'Aşırı Kötü', renk: '#7d2181', yazi: '#ffffff', emoji: '🚨' },
];

const VERI_YOK = { ad: 'Veri yok', renk: '#9aa3ad', yazi: '#ffffff', emoji: '❔', indeks: -1 };

function seviye(deger) {
  if (deger == null || Number.isNaN(deger)) return VERI_YOK;
  const i = SEVIYELER.findIndex(s => deger <= s.sinir);
  return { ...SEVIYELER[i], indeks: i };
}

// dso: Dünya Sağlık Örgütü günlük rehber değeri (µg/m³; ozon için 8 saatlik).
const KIRLETICILER = {
  pm2_5:            { kisa: 'PM2.5', ad: 'İnce partikül madde',  dso: 15,   endeks: true,  kaynak: 'Kömür/odunla ısınma, trafik ve sanayi' },
  pm10:             { kisa: 'PM10',  ad: 'Partikül madde (toz)', dso: 45,   endeks: true,  kaynak: 'Toz taşınımı, inşaat, ısınma ve trafik' },
  nitrogen_dioxide: { kisa: 'NO₂',   ad: 'Azot dioksit',         dso: 25,   endeks: true,  kaynak: 'Trafik, özellikle dizel araçlar' },
  ozone:            { kisa: 'O₃',    ad: 'Ozon',                 dso: 100,  endeks: true,  kaynak: 'Güneş ışığıyla oluşur, öğleden sonra artar' },
  sulphur_dioxide:  { kisa: 'SO₂',   ad: 'Kükürt dioksit',       dso: 40,   endeks: true,  kaynak: 'Kömürle ısınma ve termik santraller' },
  carbon_monoxide:  { kisa: 'CO',    ad: 'Karbonmonoksit',       dso: 4000, endeks: false, kaynak: 'Soba, şömine ve trafik gibi yanma kaynakları' },
};
const KIRLETICI_ANAHTARLARI = Object.keys(KIRLETICILER);
const ENDEKS_KIRLETICILERI = KIRLETICI_ANAHTARLARI.filter(k => KIRLETICILER[k].endeks);
const altEndeks = k => 'european_aqi_' + k;

// ---------- Küçük yardımcılar ----------

const gecerli = dizi => dizi.filter(v => v != null && !Number.isNaN(v));

function ortalama(dizi) {
  const v = gecerli(dizi);
  return v.length ? v.reduce((t, x) => t + x, 0) / v.length : null;
}
function enBuyuk(dizi) {
  const v = gecerli(dizi);
  return v.length ? Math.max(...v) : null;
}
function enKucuk(dizi) {
  const v = gecerli(dizi);
  return v.length ? Math.min(...v) : null;
}

function fmt(deger, basamak = 0) {
  if (deger == null || Number.isNaN(deger)) return '–';
  return deger.toLocaleString('tr-TR', { maximumFractionDigits: basamak, minimumFractionDigits: 0 });
}

const saatYaz = zaman => zaman.slice(11, 16);

function gunAdi(tarih, bugun) {
  if (tarih === bugun) return 'Bugün';
  const t = new Date(tarih + 'T12:00:00');
  const yarin = new Date(bugun + 'T12:00:00');
  yarin.setDate(yarin.getDate() + 1);
  if (t.toDateString() === yarin.toDateString()) return 'Yarın';
  return t.toLocaleDateString('tr-TR', { weekday: 'long' });
}

const kisaTarih = tarih => new Date(tarih + 'T12:00:00').toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
const kisaGun = tarih => new Date(tarih + 'T12:00:00').toLocaleDateString('tr-TR', { weekday: 'short' });

// Saatlik zaman dizisini günlere ayırır: [{ tarih, idx: [saat indeksleri] }]
function gunlereAyir(zamanlar) {
  const gunler = new Map();
  zamanlar.forEach((z, i) => {
    const g = z.slice(0, 10);
    if (!gunler.has(g)) gunler.set(g, []);
    gunler.get(g).push(i);
  });
  return [...gunler].map(([tarih, idx]) => ({ tarih, idx }));
}

// API'nin "şu an" zamanına karşılık gelen saatlik indeks.
function simdiIndeksi(zamanlar, simdiZaman) {
  if (!simdiZaman) return 0;
  const saat = simdiZaman.slice(0, 13);
  const i = zamanlar.findIndex(z => z.slice(0, 13) === saat);
  if (i >= 0) return i;
  let son = 0;
  zamanlar.forEach((z, j) => { if (z <= simdiZaman) son = j; });
  return son;
}

// Alt endeksi en yüksek olan kirletici (havayı en çok kirleten).
function baskinKirletici(kayit) {
  let enIyi = null, enDeger = -1;
  for (const k of ENDEKS_KIRLETICILERI) {
    const v = kayit[altEndeks(k)];
    if (v != null && v > enDeger) { enDeger = v; enIyi = k; }
  }
  return enIyi;
}

// [bas, son) aralığında "uzunluk" saatlik en temiz ya da en kirli pencere.
function pencereBul(degerler, bas, son, uzunluk, enKirli = false) {
  let sonuc = null;
  for (let i = bas; i + uzunluk <= son; i++) {
    const dilim = degerler.slice(i, i + uzunluk);
    if (gecerli(dilim).length < uzunluk) continue;
    const ort = ortalama(dilim);
    if (!sonuc || (enKirli ? ort > sonuc.ort : ort < sonuc.ort)) sonuc = { bas: i, son: i + uzunluk, ort };
  }
  return sonuc;
}

function trendMetni(eski, yeni) {
  if (eski == null || yeni == null) return { metin: 'belirsiz', kiyas: 'benzer', ok: '→', tur: 'ayni' };
  const fark = yeni - eski;
  if (fark <= -8) return { metin: 'iyileşecek', kiyas: 'daha iyi', ok: '↘', tur: 'iyi' };
  if (fark >= 8) return { metin: 'kötüleşecek', kiyas: 'daha kötü', ok: '↗', tur: 'kotu' };
  return { metin: 'benzer kalacak', kiyas: 'benzer', ok: '→', tur: 'ayni' };
}

// Yeterli veri olan (en az 12 saat) günler. Tahminin son günü genelde yarım kalır.
function tamGunler(saatlik) {
  return gunlereAyir(saatlik.time)
    .filter(g => gecerli(g.idx.map(i => saatlik.european_aqi[i])).length >= 12);
}
