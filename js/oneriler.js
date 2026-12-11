'use strict';

// 3. sekme: Anlık hava kalitesine göre öneri, uyarı ve tavsiyeler.

const ANA_MESAJLAR = [
  'Hava tertemiz! Dışarı çıkmak, spor yapmak ve evi havalandırmak için harika bir zaman.',
  'Hava kalitesi iyi. Herkes dış mekan aktivitelerine rahatça devam edebilir.',
  'Hava kalitesi orta. Çoğu kişi için sorun yok ama hassas gruplar uzun süreli eforu azaltmalı.',
  'Hava kirli. Dışarıda geçirdiğin süreyi azalt ve pencereleri kapalı tut.',
  'Hava çok kirli. Zorunlu olmadıkça dışarı çıkma, çıkarsan maske tak.',
  'Hava aşırı kirli! Herkes için sağlık riski var. İçeride kal, pencereleri kapat.',
];

// Her kart için 6 seviyeye karşılık gelen [durum, metin] çiftleri.
const TAVSIYELER = [
  { ikon: 'pencere', baslik: 'Pencereler', seviyeler: [
    ['iyi', 'Pencereleri açıp evi bol bol havalandırabilirsin.'],
    ['iyi', 'Evi havalandırmak için uygun bir zaman.'],
    ['dikkat', 'Kısa süreli (5–10 dk) havalandır. Mümkünse havanın en temiz olduğu saati bekle.'],
    ['kacin', 'Pencereleri kapalı tut. Havalandırmayı en temiz saate bırak.'],
    ['kacin', 'Pencereleri sıkıca kapat, kapı altlarındaki boşluklara dikkat et.'],
    ['kacin', 'Pencere ve kapıları kapalı tut. Dış havayı içeri almaktan kaçın.'],
  ] },
  { ikon: 'bisiklet', baslik: 'Dışarıda spor', seviyeler: [
    ['iyi', 'Koşu, bisiklet, yürüyüş… her şey için ideal.'],
    ['iyi', 'Dış mekan sporu için uygun.'],
    ['dikkat', 'Hafif ya da orta tempoda yap. Astım veya kalp rahatsızlığın varsa yoğun egzersizi azalt.'],
    ['kacin', 'Yoğun antrenmanı kapalı alana taşı. Dışarıda sadece hafif yürüyüş yap.'],
    ['kacin', 'Dışarıda spor yapma, kapalı alanı tercih et.'],
    ['kacin', 'Her türlü dış mekan egzersizinden kaçın.'],
  ] },
  { ikon: 'maske', baslik: 'Maske', seviyeler: [
    ['iyi', 'Maskeye gerek yok.'],
    ['iyi', 'Maskeye gerek yok.'],
    ['dikkat', 'Genelde gerek yok. Hassas gruptaysan ve uzun süre dışarıda kalacaksan FFP2 maske düşünebilirsin.'],
    ['dikkat', 'Dışarıda uzun kalacaksan FFP2/N95 maske tak. Bez ve cerrahi maskeler ince partikülleri tutmaz.'],
    ['kacin', 'Dışarı çıkarken mutlaka FFP2/N95 maske tak.'],
    ['kacin', 'Dışarı çıkmak zorundaysan FFP2/N95 maske tak ve süreyi en aza indir.'],
  ] },
  { ikon: 'insanlar', baslik: 'Çocuklar, yaşlılar ve hassas gruplar', seviyeler: [
    ['iyi', 'Herkes için güvenli.'],
    ['iyi', 'Kirliliğe çok duyarlı olanlar belirtilere dikkat etsin.'],
    ['dikkat', 'Uzun süreli dış aktiviteleri azaltın. Astım ilacınızı yanınızda taşıyın.'],
    ['kacin', 'Dışarıda geçirilen süreyi kısaltın, çocukları parkta uzun tutmayın.'],
    ['kacin', 'İçeride kalın. Nefes darlığı veya göğüs ağrısı olursa doktora başvurun.'],
    ['kacin', 'Kesinlikle içeride kalın. Belirtiler ağırlaşırsa 112\'yi arayın.'],
  ] },
  { ikon: 'ev', baslik: 'Ev içi', seviyeler: [
    ['iyi', 'Yemek pişirdikten ve temizlik yaptıktan sonra mutlaka havalandır.'],
    ['iyi', 'Ev içi hava için düzenli havalandırma yeterli.'],
    ['dikkat', 'Mum veya tütsü yakma, içeride sigara içilmesin.'],
    ['dikkat', 'Hava temizleyicin varsa çalıştır. Islak bezle toz al, süpürgede HEPA filtre kullan.'],
    ['kacin', 'Hava temizleyiciyi sürekli çalıştır. İçeride kesinlikle sigara içilmesin.'],
    ['kacin', 'Bir odayı "temiz oda" yap: kapısını kapalı tut ve hava temizleyiciyi orada çalıştır.'],
  ] },
  { ikon: 'araba', baslik: 'Ulaşım ve ısınma', seviyeler: [
    ['iyi', 'Yürümek veya bisiklete binmek için güzel bir gün.'],
    ['iyi', 'Kısa mesafeleri yürüyerek geçebilirsin.'],
    ['dikkat', 'Yoğun trafikli ana caddeler yerine ara sokaklardan yürü.'],
    ['dikkat', 'Araçta camları kapat, klimayı iç devridaim moduna al. Sobada kalitesiz kömür yakma.'],
    ['kacin', 'Gereksiz yolculuk yapma, araçta iç devridaim kullan. Soba ve şömine kullanımını azalt.'],
    ['kacin', 'Zorunlu olmadıkça yolculuk yapma. Toplu taşımada maske kullan.'],
  ] },
];

const DURUMLAR = {
  iyi:    { etiket: 'Uygun',   ikon: 'onay' },
  dikkat: { etiket: 'Dikkat',  ikon: 'uyari' },
  kacin:  { etiket: 'Kaçın',   ikon: 'yasak' },
};

const KIRLETICI_NOTLARI = {
  pm2_5: 'İnce partiküller (PM2.5) akciğerlerin derinlerine kadar inebilir. Türkiye\'de kışın en büyük kaynağı kömür ve odunla ısınmadır, bu yüzden genellikle akşam ve gece saatlerinde artar.',
  pm10: 'Kaba partiküller (PM10) çoğunlukla tozdan gelir: inşaat, yol tozu veya rüzgârla taşınan çöl tozu. Göz ve boğazda tahrişe yol açabilir.',
  nitrogen_dioxide: 'Azot dioksit (NO₂) çoğunlukla trafikten gelir. Sabah ve akşam iş çıkış saatlerinde yükselir, yoğun caddelerden uzak dur.',
  ozone: 'Ozon (O₃) güneş ışığıyla oluşur ve öğleden sonra en yüksek seviyeye çıkar. Dış aktiviteleri sabah erken saatlere veya akşama planla.',
  sulphur_dioxide: 'Kükürt dioksit (SO₂) kömür yakılmasından kaynaklanır. Göz, burun ve boğazda yanma yapabilir, astımlılar için özellikle risklidir.',
};

const Oneriler = {
  render(d) {
    const { il, simdi, saatlik } = d;
    const v = simdi.european_aqi;
    const s = seviye(v);
    const sv = Math.max(0, s.indeks);
    const ni = simdiIndeksi(saatlik.time, simdi.time);
    const son = Math.min(saatlik.time.length, ni + 24);
    const aqi = saatlik.european_aqi;

    const enTemiz = pencereBul(aqi, ni, son, 3, false);
    const enKirli = pencereBul(aqi, ni, son, 3, true);
    const sonraki = ortalama(aqi.slice(ni + 1, son));
    const trend = trendMetni(v, sonraki);
    const baskin = baskinKirletici(simdi);

    const kartlar = TAVSIYELER.map(t => {
      const [durum, metin] = t.seviyeler[sv];
      const dd = DURUMLAR[durum];
      return `
        <div class="oneri-karti ${durum}">
          <div class="oneri-ust">
            <span class="oneri-ikon">${ikon(t.ikon)}</span>
            <h3>${t.baslik}</h3>
            <span class="rozet ${durum}">${ikon(dd.ikon)} ${dd.etiket}</span>
          </div>
          <p>${metin}</p>
        </div>`;
    }).join('');

    const pencereSatiri = (p, etiket, ad, sinif) => {
      if (!p) return '';
      const ps = seviye(p.ort);
      return `
        <div class="pencere">
          <span class="pencere-ikon ${sinif}">${ikon(ad)}</span>
          <div>
            <div class="alt">${etiket}</div>
            <strong>${gunAdi(saatlik.time[p.bas].slice(0, 10), simdi.time.slice(0, 10))} ${saatYaz(saatlik.time[p.bas])}–${saatYaz(saatlik.time[p.son - 1]).slice(0, 2)}:59</strong>
          </div>
          <span class="seviye-hap" style="--r:${ps.renk};--y:${ps.yazi}">${ps.ad} · ${fmt(p.ort)}</span>
        </div>`;
    };

    const ozelUyarilar = [];
    if (baskin && KIRLETICI_NOTLARI[baskin] && sv >= 1) {
      ozelUyarilar.push({ ikon: 'deney', baslik: `Ana kirletici: ${KIRLETICILER[baskin].kisa}`, metin: KIRLETICI_NOTLARI[baskin] });
    }
    if (simdi.dust > 50) {
      ozelUyarilar.push({ ikon: 'toz', baslik: 'Çöl tozu taşınımı', metin: `Havada ${fmt(simdi.dust)} µg/m³ çöl tozu var. Toz alerjin varsa dışarıda maske tak. Arabanı yıkatmak için de birkaç gün beklemek iyi olur.` });
    }
    if (simdi.carbon_monoxide > 4000) {
      ozelUyarilar.push({ ikon: 'alev', baslik: 'Karbonmonoksit yüksek', metin: 'Soba ve şofben kullanıyorsan bacanın çektiğinden ve ortamın havalandığından emin ol. CO kokusuz ve renksizdir. Evde CO dedektörü kullanmanı öneririz.' });
    }
    if (trend.tur === 'kotu' && sv <= 2) {
      ozelUyarilar.push({ ikon: 'yukselis', baslik: 'Hava kötüleşiyor', metin: `Önümüzdeki 24 saatte hava kalitesinin düşmesi bekleniyor. Dışarıdaki işlerini ${enTemiz ? 'en temiz zaman aralığına' : 'erken saatlere'} planla.` });
    }

    document.getElementById('oneriler-icerik').innerHTML = `
      <div class="kahraman" style="--r:${s.renk};--y:${s.yazi}">
        <div class="kahraman-emoji">${ikon(s.ikon)}</div>
        <div class="kahraman-metin">
          <div class="kahraman-ust">${il.ad} · Saat ${saatYaz(simdi.time)}</div>
          <h2>Hava şu an <u>${s.ad.toLocaleLowerCase('tr-TR')}</u></h2>
          <p>${ANA_MESAJLAR[sv]}</p>
        </div>
        <div class="kahraman-aqi"><span>${fmt(v)}</span><small>AQI</small></div>
      </div>

      <div class="iki-sutun">
        <div class="panel">
          <h2 class="ik-baslik">${ikon('saat')} Önümüzdeki 24 saat</h2>
          <p class="alt">Önümüzdeki saatlerde hava kalitesi ${trend.metin} gibi görünüyor ${trend.ok}</p>
          ${pencereSatiri(enTemiz, 'Dışarı çıkmak için en iyi zaman', 'onay', 'iyi')}
          ${pencereSatiri(enKirli, 'Kaçınman gereken zaman', 'yasak', 'kacin')}
          ${this.zamanSeridi(saatlik, ni, son)}
        </div>
        <div class="panel">
          <h2 class="ik-baslik">${ikon('megafon')} Özel uyarılar</h2>
          ${ozelUyarilar.length ? ozelUyarilar.map(u => `
            <div class="ozel-uyari">
              <span>${ikon(u.ikon)}</span>
              <div><strong>${u.baslik}</strong><p>${u.metin}</p></div>
            </div>`).join('') : '<p class="alt">Şu an için özel bir uyarı yok.</p>'}
        </div>
      </div>

      <h2 class="bolum-baslik">Ne yapmalı?</h2>
      <div class="oneri-izgara">${kartlar}</div>

      <p class="dipnot">Bu öneriler genel bilgilendirme amaçlıdır, tıbbi tavsiye yerine geçmez.
      Kronik bir rahatsızlığın varsa doktorunun önerilerine uy.</p>`;
  },

  zamanSeridi(saatlik, ni, son) {
    const hucreler = [];
    for (let i = ni; i < son; i++) {
      const v = saatlik.european_aqi[i];
      const s = seviye(v);
      const saat = saatYaz(saatlik.time[i]);
      const etiket = (i - ni) % 6 === 0 ? `<em>${i === ni ? 'Şimdi' : saat}</em>` : '';
      hucreler.push(`<div class="zs-hucre" style="background:${s.renk}" title="${saat} · ${fmt(v)} (${s.ad})">${etiket}</div>`);
    }
    return `<div class="zaman-seridi">${hucreler.join('')}</div>`;
  },
};
