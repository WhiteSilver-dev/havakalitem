'use strict';

// 1. sekme: Türkiye haritası ve il detay paneli.
const Harita = {
  harita: null,
  karo: null,
  katman: null,
  mod: 'simdi',
  seciliPlaka: null,

  kur() {
    this.harita = L.map('harita', { minZoom: 4, maxZoom: 11, zoomSnap: 0.25 });
    this.turkiyeyeOdakla();
    let zamanlayici;
    window.addEventListener('resize', () => {
      clearTimeout(zamanlayici);
      zamanlayici = setTimeout(() => { this.harita.invalidateSize(); if (!this.seciliPlaka) this.turkiyeyeOdakla(); }, 200);
    });
    this.karoAyarla();
    this.katman = L.layerGroup().addTo(this.harita);

    document.getElementById('lejant').innerHTML = SEVIYELER
      .map(s => `<span><i style="background:${s.renk}"></i>${s.ad}</span>`).join('');

    const butonlar = document.querySelectorAll('#harita-mod button');
    butonlar.forEach(b => b.addEventListener('click', () => {
      this.mod = b.dataset.mod;
      butonlar.forEach(x => x.classList.toggle('aktif', x === b));
      this.ciz(App.durum.turkiye);
    }));
  },

  karoAyarla() {
    if (!this.harita) return;
    // Esri gri altlık haritası: anahtar gerektirmez, renkli işaretleri öne çıkarır.
    const koyu = document.documentElement.dataset.temaEtkin === 'koyu';
    const stil = koyu ? 'World_Dark_Gray_Base' : 'World_Light_Gray_Base';
    if (this.karo) this.harita.removeLayer(this.karo);
    this.karo = L.tileLayer(`https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/${stil}/MapServer/tile/{z}/{y}/{x}`, {
      attribution: 'Altlık &copy; <a href="https://www.esri.com/">Esri</a>, HERE, Garmin, &copy; OpenStreetMap',
      maxZoom: 16,
    }).addTo(this.harita);
  },

  turkiyeyeOdakla() {
    this.harita.fitBounds([[35.8, 25.7], [42.2, 44.8]], { padding: [6, 6] });
  },

  boyutYenile() {
    if (this.harita) setTimeout(() => this.harita.invalidateSize(), 0);
  },

  deger(k) {
    return this.mod === 'simdi' ? k.simdi.european_aqi : k.bugunMax;
  },

  ciz(turkiye) {
    if (!this.katman || !turkiye) return;
    this.katman.clearLayers();
    const z = turkiye[0].simdi.time;
    document.getElementById('harita-zaman').textContent = this.mod === 'simdi'
      ? `Saat ${saatYaz(z)} itibarıyla · 81 il`
      : `${kisaTarih(z.slice(0, 10))} günü boyunca beklenen en yüksek değer · 81 il`;

    for (const k of turkiye) {
      const v = this.deger(k);
      const s = seviye(v);
      const secili = k.il.plaka === this.seciliPlaka ? ' secili' : '';
      const ikon = L.divIcon({
        className: 'isaret-sarici',
        html: `<div class="isaret${secili}" style="--r:${s.renk};--y:${s.yazi}">${fmt(v)}</div>`,
        iconSize: [30, 30],
        iconAnchor: [15, 15],
      });
      L.marker([k.il.lat, k.il.lon], { icon: ikon, riseOnHover: true, alt: `${k.il.ad}: ${s.ad}` })
        .bindTooltip(`<strong>${k.il.ad}</strong><br>${s.emoji} ${s.ad} · ${fmt(v)}`, { direction: 'top', offset: [0, -14] })
        .on('click', () => this.detayGoster(k.il))
        .addTo(this.katman);
    }
  },

  async detayGoster(il) {
    this.seciliPlaka = il.plaka;
    this.ciz(App.durum.turkiye);
    const panel = document.getElementById('il-detay');
    panel.innerHTML = `<div class="yukleniyor"><span class="donen"></span>${il.ad} yükleniyor…</div>`;
    if (window.matchMedia('(max-width: 900px)').matches) panel.scrollIntoView({ behavior: 'smooth', block: 'start' });

    try {
      const d = await ilDetayGetir(il);
      if (this.seciliPlaka !== il.plaka) return;
      panel.innerHTML = this.detayHtml(d);
      panel.querySelector('[data-eylem="sehrim"]')?.addEventListener('click', () => App.sehirDegistir(il.plaka));
      panel.querySelector('[data-eylem="tahmin"]').addEventListener('click', () => {
        App.sehirDegistir(il.plaka);
        App.sekmeAc('tahmin');
      });
      panel.querySelector('[data-eylem="kapat"]').addEventListener('click', () => this.detayKapat());
      this.miniGrafik(d);
    } catch (e) {
      panel.innerHTML = `<div class="bos">⚠️ ${il.ad} verisi alınamadı.<br><small>${e.message}</small></div>`;
    }
  },

  detayKapat() {
    this.seciliPlaka = null;
    this.ciz(App.durum.turkiye);
    document.getElementById('il-detay').innerHTML = this.bosPanel();
  },

  bosPanel() {
    return `<div class="bos"><div class="bos-ikon">👆</div>Detaylı bilgi için haritadan bir ile tıkla.</div>`;
  },

  detayHtml(d) {
    const { il, simdi, saatlik } = d;
    const s = seviye(simdi.european_aqi);
    const bugun = gunlereAyir(saatlik.time)[0];
    const bugunDeg = bugun.idx.map(i => saatlik.european_aqi[i]);
    const maxV = enBuyuk(bugunDeg), minV = enKucuk(bugunDeg);
    const maxSaat = saatYaz(saatlik.time[bugun.idx[bugunDeg.indexOf(maxV)]]);
    const minSaat = saatYaz(saatlik.time[bugun.idx[bugunDeg.indexOf(minV)]]);
    const baskin = baskinKirletici(simdi);
    const sehrimMi = App.durum.seciliIl.plaka === il.plaka;

    const satirlar = KIRLETICI_ANAHTARLARI.map(k => {
      const m = KIRLETICILER[k];
      const v = simdi[k];
      const alt = m.endeks ? simdi[altEndeks(k)] : null;
      const as = seviye(alt);
      const kat = v != null ? v / m.dso : null;
      const genislik = m.endeks ? Math.min(100, alt ?? 0) : Math.min(100, (kat ?? 0) * 50);
      const renk = m.endeks ? as.renk : 'var(--soluk)';
      const dsoNotu = kat != null && kat > 1 ? `<span class="dso-asim">DSÖ sınırının ${fmt(kat, 1)} katı</span>` : '';
      return `
        <div class="kirletici${k === baskin ? ' baskin' : ''}" title="${m.ad} — ${m.kaynak}">
          <div class="k-ad"><strong>${m.kisa}</strong><small>${m.ad}</small></div>
          <div class="k-cubuk"><span style="width:${genislik}%;background:${renk}"></span></div>
          <div class="k-deger">${fmt(v, 1)} <small>µg/m³</small>${dsoNotu}</div>
        </div>`;
    }).join('');

    return `
      <div class="detay-ust">
        <div>
          <h2>${il.ad}</h2>
          <p class="alt">${il.bolge} Bölgesi · Saat ${saatYaz(simdi.time)}</p>
        </div>
        <button class="ikon-btn kucuk" data-eylem="kapat" title="Kapat" aria-label="Kapat">✕</button>
      </div>
      <div class="detay-ozet">
        <div class="buyuk-aqi" style="--r:${s.renk};--y:${s.yazi}">
          <span>${fmt(simdi.european_aqi)}</span><small>AQI</small>
        </div>
        <div>
          <div class="seviye-ad">${s.emoji} ${s.ad}</div>
          <div class="alt">Bugün en düşük <b>${fmt(minV)}</b> (${minSaat}), en yüksek <b>${fmt(maxV)}</b> (${maxSaat})</div>
          ${baskin ? `<div class="alt">Ana kirletici: <b>${KIRLETICILER[baskin].kisa}</b></div>` : ''}
        </div>
      </div>
      <h3 class="ara-baslik">Kirleticiler</h3>
      <div class="kirleticiler">${satirlar}</div>
      ${simdi.dust > 20 ? `<p class="not">🏜️ Çöl tozu: <b>${fmt(simdi.dust)} µg/m³</b></p>` : ''}
      <h3 class="ara-baslik">Bugün saat saat</h3>
      <div class="mini-grafik"><canvas id="mini-grafik"></canvas></div>
      <div class="detay-butonlar">
        ${sehrimMi ? '<span class="rozet-sehrim">📍 Şehrin</span>' : '<button class="btn" data-eylem="sehrim">📍 Şehrim yap</button>'}
        <button class="btn birincil" data-eylem="tahmin">📈 5 günlük tahmin</button>
      </div>`;
  },

  miniGrafik(d) {
    const canvas = document.getElementById('mini-grafik');
    if (!canvas || !window.Chart) return;
    Grafik.yokEt(canvas);
    const bugun = gunlereAyir(d.saatlik.time)[0];
    const degerler = bugun.idx.map(i => d.saatlik.european_aqi[i]);
    const etiketler = bugun.idx.map(i => saatYaz(d.saatlik.time[i]));
    const ni = simdiIndeksi(d.saatlik.time, d.simdi.time);
    new Chart(canvas, {
      type: 'bar',
      data: {
        labels: etiketler,
        datasets: [{
          data: degerler,
          backgroundColor: degerler.map(v => seviye(v).renk),
          borderRadius: 3,
          borderSkipped: false,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 300 },
        layout: { padding: { top: 14 } },
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: c => ` AQI ${fmt(c.parsed.y)} · ${seviye(c.parsed.y).ad}` } },
          simdiCizgisi: { indeks: ni < bugun.idx.length ? ni : -1, renk: Grafik.renkler().metin },
        },
        scales: {
          x: { grid: { display: false }, ticks: { maxRotation: 0, autoSkip: true, maxTicksLimit: 8 } },
          y: { beginAtZero: true, suggestedMax: 60, ticks: { maxTicksLimit: 5 } },
        },
      },
    });
  },
};
