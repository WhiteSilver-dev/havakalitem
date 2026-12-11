'use strict';

const bugunIkon = k => ikon(seviye(k.simdi.european_aqi).ikon);

// 4. sekme: Seçili il ve Türkiye geneli için özet.
const Ozet = {
  render(turkiye, d) {
    const kutu = document.getElementById('ozet-icerik');
    kutu.innerHTML = this.sehirOzeti(d) + this.favorilerOzeti(turkiye) + this.turkiyeOzeti(turkiye);

    kutu.querySelectorAll('[data-plaka]').forEach(el => el.addEventListener('click', () => {
      const il = ILLER.find(i => i.plaka === Number(el.dataset.plaka));
      App.sekmeAc('harita');
      Harita.detayGoster(il);
    }));
    this.ulusalGrafik(turkiye);
  },

  sehirOzeti(d) {
    const { il, simdi, saatlik } = d;
    const bugunTarih = simdi.time.slice(0, 10);
    const gunler = tamGunler(saatlik);
    const deger = g => g ? g.idx.map(i => saatlik.european_aqi[i]) : [];
    const bugun = deger(gunler[0]), yarin = deger(gunler[1]);
    const bugunOrt = ortalama(bugun), yarinOrt = ortalama(yarin);
    const s = seviye(simdi.european_aqi);
    const sb = seviye(bugunOrt), sy = seviye(yarinOrt);
    const trend = trendMetni(bugunOrt, yarinOrt);
    const baskin = baskinKirletici(simdi);
    const ni = simdiIndeksi(saatlik.time, simdi.time);
    const enTemiz = pencereBul(saatlik.european_aqi, ni, Math.min(saatlik.time.length, ni + 24), 3, false);

    // Önümüzdeki 5 günün en iyi ve en kötü günü.
    const gunOrt = gunler.map(g => ({ tarih: g.tarih, ort: ortalama(deger(g)) })).filter(g => g.ort != null);
    const enIyiGun = gunOrt.reduce((a, b) => (b.ort < a.ort ? b : a), gunOrt[0]);
    const enKotuGun = gunOrt.reduce((a, b) => (b.ort > a.ort ? b : a), gunOrt[0]);

    const cumle = `${il.ad} için bugün hava genel olarak <b>${sb.ad.toLocaleLowerCase('tr-TR')}</b>. `
      + `Yarın ise <b>${sy.ad.toLocaleLowerCase('tr-TR')}</b> seviyede, bugüne göre <b>${trend.kiyas}</b> ${trend.ok} bir hava bekleniyor.`
      + (enTemiz ? ` Dışarı çıkmak için en uygun zaman <b>${gunAdi(saatlik.time[enTemiz.bas].slice(0, 10), bugunTarih).toLocaleLowerCase('tr-TR')} ${saatYaz(saatlik.time[enTemiz.bas])}</b> civarı.` : '');

    const kutucuk = (etiket, deger, alt, sv) => `
      <div class="kutucuk">
        <div class="alt">${etiket}</div>
        <div class="kutucuk-deger">${sv ? `<i class="nokta" style="background:${sv.renk}"></i>` : ''}${deger}</div>
        ${alt ? `<div class="alt kucuk-yazi">${alt}</div>` : ''}
      </div>`;

    return `
      <section class="panel sehir-ozet">
        <div class="panel-baslik">
          <h2 class="ik-baslik">${ikon('konum')} ${il.ad}</h2>
          <span class="seviye-hap" style="--r:${s.renk};--y:${s.yazi}">${ikon(s.ikon)} Şu an ${s.ad} · ${fmt(simdi.european_aqi)}</span>
        </div>
        <p class="ozet-cumle">${cumle}</p>
        <div class="kutucuklar">
          ${kutucuk('Bugün ortalama', fmt(bugunOrt), `↓ ${fmt(enKucuk(bugun))} · ↑ ${fmt(enBuyuk(bugun))}`, sb)}
          ${kutucuk('Yarın ortalama', fmt(yarinOrt), `${trend.ok} ${trend.metin}`, sy)}
          ${kutucuk('Ana kirletici', baskin ? KIRLETICILER[baskin].kisa : '–', baskin ? KIRLETICILER[baskin].ad : '')}
          ${kutucuk('5 günün en iyisi', enIyiGun ? gunAdi(enIyiGun.tarih, bugunTarih) : '–', enIyiGun ? `Ort. ${fmt(enIyiGun.ort)} · ${seviye(enIyiGun.ort).ad}` : '', enIyiGun && seviye(enIyiGun.ort))}
          ${kutucuk('5 günün en kötüsü', enKotuGun ? gunAdi(enKotuGun.tarih, bugunTarih) : '–', enKotuGun ? `Ort. ${fmt(enKotuGun.ort)} · ${seviye(enKotuGun.ort).ad}` : '', enKotuGun && seviye(enKotuGun.ort))}
        </div>
      </section>`;
  },

  // Favori illerin yan yana karşılaştırması.
  favorilerOzeti(turkiye) {
    const favoriler = Favoriler.liste();
    if (!favoriler.length) {
      return `
        <section class="panel favori-bos">
          <h2 class="ik-baslik">${ikon('yildiz', 'dolu')} Favorilerim</h2>
          <p class="alt">Henüz favori ilin yok. Harita sekmesinde bir ile tıklayıp <b>Favorilere ekle</b> diyerek
          en fazla 3 il ekleyebilirsin. Hepsini burada yan yana karşılaştırırsın.</p>
        </section>`;
    }

    const kartlar = favoriler.map(p => {
      const k = turkiye.find(x => x.il.plaka === p);
      if (!k) return '';
      const bugun = k.simdi.time.slice(0, 10);
      const gunler = gunlereAyir(k.saatler);
      const yarin = gunler[1] ? ortalama(gunler[1].idx.map(i => k.aqi[i])) : null;
      const v = k.simdi.european_aqi;
      const s = seviye(v), sy = seviye(yarin);
      const trend = trendMetni(k.bugunOrt, yarin);
      const baskin = baskinKirletici(k.simdi);
      return `
        <div class="favori-kart tiklanir" data-plaka="${p}" style="--r:${s.renk};--y:${s.yazi}">
          <div class="favori-kart-ust">
            <strong>${k.il.ad}</strong>
            <span class="seviye-hap">${ikon(s.ikon)} ${s.ad}</span>
          </div>
          <div class="favori-kart-deger">${fmt(v)} <small>AQI</small></div>
          <dl>
            <div><dt>Bugün en yüksek</dt><dd>${fmt(k.bugunMax)}</dd></div>
            <div><dt>Yarın ortalama</dt><dd><i class="nokta" style="background:${sy.renk}"></i>${fmt(yarin)} ${trend.ok}</dd></div>
            <div><dt>Ana kirletici</dt><dd>${baskin ? KIRLETICILER[baskin].kisa : '–'}</dd></div>
          </dl>
        </div>`;
    }).join('');

    // En temiz favoriyi vurgula.
    const enIyi = favoriler
      .map(p => turkiye.find(x => x.il.plaka === p))
      .filter(Boolean)
      .sort((a, b) => a.simdi.european_aqi - b.simdi.european_aqi)[0];
    const not = favoriler.length > 1 && enIyi
      ? `<p class="alt">Favorilerin arasında şu an havası en temiz olan: <b>${enIyi.il.ad}</b> ${bugunIkon(enIyi)}</p>`
      : '';

    return `
      <section class="panel">
        <div class="panel-baslik"><h2 class="ik-baslik">${ikon('yildiz', 'dolu')} Favorilerim</h2>${not}</div>
        <div class="favori-kartlar">${kartlar}</div>
      </section>`;
  },

  turkiyeOzeti(turkiye) {
    const gecerliler = turkiye.filter(k => k.simdi.european_aqi != null);
    const sirali = [...gecerliler].sort((a, b) => a.simdi.european_aqi - b.simdi.european_aqi);
    const ort = ortalama(gecerliler.map(k => k.simdi.european_aqi));
    const so = seviye(ort);
    const kotuSayisi = gecerliler.filter(k => k.simdi.european_aqi > 60).length;
    const enTemiz = sirali[0], enKirli = sirali[sirali.length - 1];

    // Seviye dağılımı
    const sayilar = SEVIYELER.map(() => 0);
    gecerliler.forEach(k => sayilar[seviye(k.simdi.european_aqi).indeks]++);
    const dagilim = SEVIYELER.map((s, i) => sayilar[i]
      ? `<div class="dagilim-parca" style="flex:${sayilar[i]};background:${s.renk};color:${s.yazi}" title="${s.ad}: ${sayilar[i]} il">${sayilar[i]}</div>`
      : '').join('');

    // Bölge ortalamaları
    const bolgeler = BOLGELER.map(b => {
      const iller = gecerliler.filter(k => k.il.bolge === b);
      return { ad: b, ort: ortalama(iller.map(k => k.simdi.european_aqi)) };
    }).sort((a, b) => b.ort - a.ort);
    const bolgeMax = Math.max(100, ...bolgeler.map(b => b.ort));
    const bolgeSatirlari = bolgeler.map(b => {
      const s = seviye(b.ort);
      return `
        <div class="bolge-satir">
          <span class="bolge-ad">${b.ad}</span>
          <div class="bolge-cubuk"><span style="width:${(b.ort / bolgeMax) * 100}%;background:${s.renk}"></span></div>
          <span class="bolge-deger">${fmt(b.ort)}</span>
        </div>`;
    }).join('');

    const liste = (iller) => iller.map((k, i) => {
      const s = seviye(k.simdi.european_aqi);
      return `
        <li data-plaka="${k.il.plaka}" tabindex="0">
          <span class="sira">${i + 1}</span>
          <span class="liste-ad">${k.il.ad}</span>
          <span class="seviye-hap" style="--r:${s.renk};--y:${s.yazi}">${fmt(k.simdi.european_aqi)}</span>
        </li>`;
    }).join('');

    return `
      <h2 class="bolum-baslik ik-baslik">${ikon('bayrak')} Türkiye geneli <small class="alt">· Saat ${saatYaz(turkiye[0].simdi.time)}</small></h2>
      <div class="kutucuklar dortlu">
        <div class="kutucuk"><div class="alt">Türkiye ortalaması</div><div class="kutucuk-deger"><i class="nokta" style="background:${so.renk}"></i>${fmt(ort)}</div><div class="alt kucuk-yazi">${so.ad}</div></div>
        <div class="kutucuk"><div class="alt">Havası kötü olan il</div><div class="kutucuk-deger">${kotuSayisi} <small>/ ${gecerliler.length}</small></div><div class="alt kucuk-yazi">AQI 60'ın üzerinde</div></div>
        <div class="kutucuk tiklanir" data-plaka="${enTemiz.il.plaka}"><div class="alt">En temiz il</div><div class="kutucuk-deger"><i class="nokta" style="background:${seviye(enTemiz.simdi.european_aqi).renk}"></i>${enTemiz.il.ad}</div><div class="alt kucuk-yazi">AQI ${fmt(enTemiz.simdi.european_aqi)}</div></div>
        <div class="kutucuk tiklanir" data-plaka="${enKirli.il.plaka}"><div class="alt">En kirli il</div><div class="kutucuk-deger"><i class="nokta" style="background:${seviye(enKirli.simdi.european_aqi).renk}"></i>${enKirli.il.ad}</div><div class="alt kucuk-yazi">AQI ${fmt(enKirli.simdi.european_aqi)}</div></div>
      </div>

      <div class="panel">
        <h3>İllerin seviyelere göre dağılımı</h3>
        <div class="dagilim">${dagilim}</div>
        <div class="lejant satir-ici">${SEVIYELER.map((s, i) => `<span><i style="background:${s.renk}"></i>${s.ad} (${sayilar[i]})</span>`).join('')}</div>
      </div>

      <div class="iki-sutun">
        <div class="panel">
          <h3>Bölgelere göre ortalama</h3>
          <div class="bolgeler">${bolgeSatirlari}</div>
        </div>
        <div class="panel">
          <h3>Türkiye ortalaması · 5 günlük seyir</h3>
          <div class="grafik-kutu kisa"><canvas id="ulusal-grafik"></canvas></div>
        </div>
      </div>

      <div class="iki-sutun">
        <div class="panel">
          <h3 class="ik-baslik">${ikon('yaprak')} En temiz 10 il</h3>
          <ol class="il-listesi">${liste(sirali.slice(0, 10))}</ol>
        </div>
        <div class="panel">
          <h3 class="ik-baslik">${ikon('fabrika')} En kirli 10 il</h3>
          <ol class="il-listesi">${liste(sirali.slice(-10).reverse())}</ol>
        </div>
      </div>`;
  },

  ulusalGrafik(turkiye) {
    const canvas = document.getElementById('ulusal-grafik');
    if (!canvas || !window.Chart) return;
    Grafik.yokEt(canvas);
    const r = Grafik.renkler();
    // Son günün yarım kalan saatlerini at: tüm illerde verisi olan saatler.
    const tumZamanlar = turkiye[0].saatler;
    let sonGecerli = tumZamanlar.length;
    while (sonGecerli > 0 && turkiye.some(k => k.aqi[sonGecerli - 1] == null)) sonGecerli--;
    const zamanlar = tumZamanlar.slice(0, sonGecerli);
    const ortalamalar = zamanlar.map((_, i) => ortalama(turkiye.map(k => k.aqi[i])));
    const bugun = turkiye[0].simdi.time.slice(0, 10);
    const ni = simdiIndeksi(zamanlar, turkiye[0].simdi.time);
    const maxV = enBuyuk(ortalamalar) ?? 0;

    new Chart(canvas, {
      type: 'line',
      data: {
        labels: zamanlar,
        datasets: [{
          data: ortalamalar,
          borderWidth: 2.5,
          pointRadius: 0,
          tension: 0.3,
          borderColor: r.vurgu,
          segment: { borderColor: c => seviye(c.p1.parsed.y).renk },
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 400 },
        interaction: { mode: 'index', intersect: false },
        layout: { padding: { top: 16 } },
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              title: ([c]) => `${gunAdi(c.label.slice(0, 10), bugun)} ${saatYaz(c.label)}`,
              label: c => ` Ortalama AQI ${fmt(c.parsed.y)} · ${seviye(c.parsed.y).ad}`,
            },
          },
          seviyeBantlari: { aktif: true },
          simdiCizgisi: { indeks: ni, renk: r.metin },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: {
              autoSkip: false,
              maxRotation: 0,
              callback(_v, i) {
                const z = zamanlar[i];
                return z.endsWith('T12:00') ? kisaGun(z.slice(0, 10)) : null;
              },
            },
          },
          y: { beginAtZero: true, max: Math.max(60, Math.ceil(maxV / 20) * 20), ticks: { maxTicksLimit: 5 } },
        },
      },
    });
  },
};
