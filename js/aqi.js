'use strict';

// Avrupa Hava Kalitesi Endeksi (EAQI) seviyeleri. Renkler Avrupa Çevre Ajansı skalasından.
const SEVIYELER = [
  { sinir: 20,       ad: 'İyi',        renk: '#4fc3c7', yazi: '#06363a', ikon: 'seviye0' },
  { sinir: 40,       ad: 'Makul',      renk: '#5cb88a', yazi: '#08321d', ikon: 'seviye1' },
  { sinir: 60,       ad: 'Orta',       renk: '#e9c84a', yazi: '#3a2e00', ikon: 'seviye2' },
  { sinir: 80,       ad: 'Kötü',       renk: '#e0583f', yazi: '#ffffff', ikon: 'seviye3' },
  { sinir: 100,      ad: 'Çok Kötü',   renk: '#a8264b', yazi: '#ffffff', ikon: 'seviye4' },
  { sinir: Infinity, ad: 'Aşırı Kötü', renk: '#6b3a99', yazi: '#ffffff', ikon: 'seviye5' },
];

const VERI_YOK = { ad: 'Veri yok', renk: '#94a3b8', yazi: '#ffffff', ikon: 'bilinmiyor', indeks: -1 };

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
// Her kirletici için sade dilde açıklama: ne olduğu, nereden geldiği, etkisi ve ne yapılmalı.
const KIRLETICI_ACIKLAMALARI = {
  pm2_5: {
    nedir: 'Havada asılı kalan, 2,5 mikrometreden küçük toz, is ve duman parçacıkları. Saç telinden yaklaşık 30 kat incedir, gözle görülmez. Şehirlerdeki gri pusun ana sebebidir.',
    kaynaklar: ['Kömür ve odun sobaları (kışın en büyük kaynak)', 'Araç egzozu, özellikle dizel', 'Fabrikalar ve termik santraller', 'Orman ve anız yangınları'],
    etki: 'O kadar küçüktür ki akciğerlerin en derinine iner, oradan kana karışabilir. Astım, bronşit, kalp krizi ve inme riskini artırır. Sağlık açısından en tehlikeli kirleticidir.',
    oneri: 'Yüksekse pencereleri kapat, dışarıda FFP2/N95 maske tak. Bez ve cerrahi maskeler bu kadar ince parçacıkları tutamaz.',
  },
  pm10: {
    nedir: '10 mikrometreden küçük, daha kaba toz parçacıkları. PM2.5\'i de içine alır, yani PM10 yüksekse genelde ince toz da yüksektir.',
    kaynaklar: ['Yol tozu ve inşaat alanları', 'Rüzgârla gelen çöl tozu (Afrika ve Arabistan\'dan)', 'Kömür ve odunla ısınma', 'Taş ocakları ve maden sahaları'],
    etki: 'Burun ve boğazda tahriş, öksürük, gözlerde kaşıntı yapar. Astımlılarda kriz tetikleyebilir.',
    oneri: 'Toz kalkan yerlerden uzak dur. Çöl tozu varsa dışarıda maske tak, toz geçene kadar evi az havalandır.',
  },
  nitrogen_dioxide: {
    nedir: 'Kırmızımsı kahverengi, keskin kokulu bir gaz. Motorlarda ve kazanlarda yakıt yüksek sıcaklıkta yanınca oluşur.',
    kaynaklar: ['Trafik, özellikle dizel araçlar (en büyük kaynak)', 'Doğalgaz kazanları ve santraller', 'Sanayi tesisleri'],
    etki: 'Solunum yollarını tahriş eder, akciğerlerin enfeksiyonlara direncini düşürür. Uzun vadede çocuklarda astım gelişimiyle ilişkilidir.',
    oneri: 'Yoğun trafikli caddelerden uzak dur, ara sokaklardan yürü. Sabah ve akşam iş çıkış saatlerinde daha yüksektir.',
  },
  ozone: {
    nedir: 'Yer seviyesinde oluşan ozon gazı. Doğrudan salınmaz; egzoz gazları güneş ışığıyla tepkimeye girince oluşur. Gökyüzündeki ozon tabakası bizi korur ama yerde soluduğumuz ozon zararlıdır.',
    kaynaklar: ['Güneşli ve sıcak havalarda egzoz gazlarının tepkimesi', 'Yazın öğleden sonra en yüksek seviyeye çıkar', 'Şehirlerden rüzgârla kırsala da taşınır'],
    etki: 'Göğüste sıkışma, öksürük ve nefes darlığı yapar. Spor yaparken daha fazla solunduğu için etkisi artar.',
    oneri: 'Dışarıdaki sporu sabah erken saatlere veya akşama kaydır. Öğle sıcağında yoğun efordan kaçın.',
  },
  sulphur_dioxide: {
    nedir: 'Keskin, yanık kibrit kokulu bir gaz. İçinde kükürt bulunan yakıtlar yakılınca ortaya çıkar.',
    kaynaklar: ['Kalitesiz (kükürtlü) kömürle ısınma', 'Kömürlü termik santraller', 'Fuel-oil kullanan sanayi tesisleri'],
    etki: 'Göz, burun ve boğazda yanma yapar. Astımlılarda bronşları birkaç dakika içinde daraltabilir.',
    oneri: 'Sobada kaliteli, sertifikalı kömür kullan. Astımın varsa yüksek olduğu saatlerde dışarı çıkma, ilacını yanında taşı.',
  },
  carbon_monoxide: {
    nedir: 'Renksiz, kokusuz ve tatsız bir gaz. Yakıt tam yanmadığında oluşur. Fark edilmesi çok zordur, bu yüzden "sessiz katil" denir.',
    kaynaklar: ['İyi yanmayan soba ve şofbenler', 'Araç egzozu', 'Kapalı alanda yakılan mangal ve ızgaralar'],
    etki: 'Kandaki oksijen taşınmasını engeller. Baş ağrısı, baş dönmesi ve bulantı yapar, kapalı alanda yüksek dozda öldürücüdür. Dış havadaki seviyesi genelde düşüktür, asıl tehlike evin içindedir.',
    oneri: 'Evde CO dedektörü kullan, sobanın bacasını her kış kontrol ettir. Kapalı alanda mangal yakma.',
  },
};

const KIRLETICI_ANAHTARLARI = Object.keys(KIRLETICILER);
const ENDEKS_KIRLETICILERI = KIRLETICI_ANAHTARLARI.filter(k => KIRLETICILER[k].endeks);
const altEndeks = k => 'european_aqi_' + k;

// Değere göre seviyeler arasında yumuşak geçişli renk (ısı yüzeyi için). [r, g, b] döner.
// Durak renkleri SEVIYELER tablosundan gelir, böylece palet tek yerden yönetilir.
const hexRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const RENK_DURAKLARI = SEVIYELER.map((s, i) => [10 + i * 20, hexRgb(s.renk)]);
function yumusakRenk(deger) {
  const d = RENK_DURAKLARI;
  if (deger <= d[0][0]) return d[0][1];
  for (let i = 1; i < d.length; i++) {
    if (deger <= d[i][0]) {
      const t = (deger - d[i - 1][0]) / (d[i][0] - d[i - 1][0]);
      return d[i][1].map((c, j) => Math.round(d[i - 1][1][j] + (c - d[i - 1][1][j]) * t));
    }
  }
  return d[d.length - 1][1];
}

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
