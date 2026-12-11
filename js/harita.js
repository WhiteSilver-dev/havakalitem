'use strict';

// Kirlilik değerlerinden yumuşak geçişli bir renk yüzeyi çizen Leaflet katmanı.
// Her ilin merkezindeki değer, ters mesafe ağırlıklandırma (IDW) ile çevresine yayılır,
// sonuç Türkiye sınırlarına kırpılır. Böylece iller arasındaki renk geçişi yumuşak olur.
const IsiKatmani = window.L && L.Layer.extend({
  initialize(noktalarFn) {
    this.noktalarFn = noktalarFn;
  },

  onAdd(harita) {
    this._harita = harita;
    this._tuval = L.DomUtil.create('canvas', 'isi-tuvali');
    harita.getPane('isiPane').appendChild(this._tuval);
    harita.on('moveend zoomend resize', this.ciz, this);
    harita.on('zoomstart', this._gizle, this);
    this.ciz();
  },

  onRemove(harita) {
    L.DomUtil.remove(this._tuval);
    harita.off('moveend zoomend resize', this.ciz, this);
    harita.off('zoomstart', this._gizle, this);
  },

  _gizle() {
    if (this._tuval) this._tuval.style.opacity = 0;
  },

  ciz() {
    const harita = this._harita;
    if (!harita) return;
    const tuval = this._tuval;
    const boyut = harita.getSize();
    const oran = window.devicePixelRatio || 1;
    L.DomUtil.setPosition(tuval, harita.containerPointToLayerPoint([0, 0]));
    tuval.width = boyut.x * oran;
    tuval.height = boyut.y * oran;
    tuval.style.width = boyut.x + 'px';
    tuval.style.height = boyut.y + 'px';
    const ctx = tuval.getContext('2d');
    ctx.setTransform(oran, 0, 0, oran, 0, 0);
    ctx.clearRect(0, 0, boyut.x, boyut.y);

    const noktalar = this.noktalarFn()
      .filter(n => n.deger != null)
      .map(n => ({ p: harita.latLngToContainerPoint([n.lat, n.lon]), v: n.deger }));
    if (!noktalar.length) return;

    // 1) Düşük çözünürlüklü ızgarada IDW ile değer hesapla, renge çevir.
    const ADIM = 5;
    const gw = Math.ceil(boyut.x / ADIM) + 1;
    const gh = Math.ceil(boyut.y / ADIM) + 1;
    const kucuk = document.createElement('canvas');
    kucuk.width = gw;
    kucuk.height = gh;
    const kctx = kucuk.getContext('2d');
    const resim = kctx.createImageData(gw, gh);
    for (let gy = 0; gy < gh; gy++) {
      const y = gy * ADIM;
      for (let gx = 0; gx < gw; gx++) {
        const x = gx * ADIM;
        let pay = 0, payda = 0, tam = null;
        for (const n of noktalar) {
          const dx = n.p.x - x, dy = n.p.y - y;
          const d2 = dx * dx + dy * dy;
          if (d2 < 1) { tam = n.v; break; }
          const w = 1 / (d2 * Math.sqrt(d2)); // 1 / mesafe³: her il kendi çevresinde baskın kalır
          pay += w * n.v;
          payda += w;
        }
        const [r, g, b] = yumusakRenk(tam ?? pay / payda);
        const i = (gy * gw + gx) * 4;
        resim.data[i] = r;
        resim.data[i + 1] = g;
        resim.data[i + 2] = b;
        resim.data[i + 3] = 255;
      }
    }
    kctx.putImageData(resim, 0, 0);

    // 2) Türkiye sınırlarıyla kırp ve ızgarayı yumuşatarak büyüt.
    ctx.save();
    ctx.beginPath();
    for (const f of IL_SINIRLARI.features) {
      for (const poligon of f.geometry.coordinates) {
        for (const halka of poligon) {
          halka.forEach(([lon, lat], j) => {
            const p = harita.latLngToContainerPoint([lat, lon]);
            if (j === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
          });
          ctx.closePath();
        }
      }
    }
    ctx.clip('evenodd');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.globalAlpha = 0.82;
    ctx.drawImage(kucuk, 0, 0, gw * ADIM, gh * ADIM);
    ctx.restore();
    tuval.style.opacity = 1;
  },
});

// 1. sekme: Türkiye haritası ve il detay paneli.
const Harita = {
  harita: null,
  karo: null,
  katman: null,
  isi: null,
  sinirlar: null,
  mod: 'simdi',
  seciliPlaka: null,

  kur() {
    this.harita = L.map('harita', { minZoom: 4, maxZoom: 11, zoomSnap: 0.25 });
    this.harita.createPane('isiPane').style.zIndex = 350;
    this.harita.createPane('sinirPane').style.zIndex = 420;
    this.turkiyeyeOdakla();
    this.karoAyarla();

    this.isi = new IsiKatmani(() => (App.durum.turkiye || [])
      .map(k => ({ lat: k.il.lat, lon: k.il.lon, deger: this.deger(k) })));
    this.isi.addTo(this.harita);
    this.sinirlariKur();
    this.katman = L.layerGroup().addTo(this.harita);

    let zamanlayici;
    window.addEventListener('resize', () => {
      clearTimeout(zamanlayici);
      zamanlayici = setTimeout(() => { this.harita.invalidateSize(); if (!this.seciliPlaka) this.turkiyeyeOdakla(); }, 200);
    });

    document.getElementById('lejant').innerHTML =
      `<div class="lejant-gradyan" style="background:linear-gradient(90deg, ${SEVIYELER.map(s => s.renk).join(', ')})"></div>`
      + `<div class="lejant-etiketler">${SEVIYELER.map(s => `<span>${s.ad}</span>`).join('')}</div>`;

    const butonlar = document.querySelectorAll('#harita-mod button');
    butonlar.forEach(b => b.addEventListener('click', () => {
      this.mod = b.dataset.mod;
      butonlar.forEach(x => x.classList.toggle('aktif', x === b));
      this.ciz(App.durum.turkiye);
      Favoriler.cubukCiz(App.durum.turkiye);
    }));
  },

  // İl sınırları: ince çizgi, üzerine gelince vurgulanır, tıklanınca detay açılır.
  sinirlariKur() {
    this.sinirlar = L.geoJSON(IL_SINIRLARI, {
      pane: 'sinirPane',
      style: () => this.sinirStili(false),
      onEachFeature: (f, katman) => {
        const il = ILLER.find(i => i.plaka === f.properties.plaka);
        katman.on('mouseover', () => { katman.setStyle(this.sinirStili(true)); katman.bringToFront(); });
        katman.on('mouseout', () => katman.setStyle(this.sinirStili(false)));
        katman.on('click', () => this.detayGoster(il));
        katman.bindTooltip(() => {
          const k = App.durum.turkiye?.find(x => x.il.plaka === il.plaka);
          const v = k ? this.deger(k) : null;
          const s = seviye(v);
          return `<strong>${il.ad}</strong><br><span class="ik-satir">${ikon(s.ikon)} ${s.ad} · ${fmt(v)}</span>`;
        }, { sticky: true, direction: 'top', offset: [0, -8] });
      },
    }).addTo(this.harita);
  },

  sinirStili(vurgulu) {
    const koyu = document.documentElement.dataset.temaEtkin === 'koyu';
    return {
      color: vurgulu ? (koyu ? '#ffffff' : '#0d1a24') : (koyu ? 'rgba(10,15,20,.55)' : 'rgba(255,255,255,.85)'),
      weight: vurgulu ? 2.5 : 1,
      fillColor: '#ffffff',
      fillOpacity: vurgulu ? 0.12 : 0,
    };
  },

  turkiyeyeOdakla() {
    this.harita.fitBounds([[35.8, 25.7], [42.2, 44.8]], { padding: [6, 6] });
  },

  karoAyarla() {
    if (!this.harita) return;
    // Esri gri altlık haritası: anahtar gerektirmez, renkli yüzeyi öne çıkarır.
    const koyu = document.documentElement.dataset.temaEtkin === 'koyu';
    const stil = koyu ? 'World_Dark_Gray_Base' : 'World_Light_Gray_Base';
    if (this.karo) this.harita.removeLayer(this.karo);
    this.karo = L.tileLayer(`https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/${stil}/MapServer/tile/{z}/{y}/{x}`, {
      attribution: 'Altlık &copy; <a href="https://www.esri.com/">Esri</a>, HERE, Garmin, &copy; OpenStreetMap',
      maxZoom: 16,
    }).addTo(this.harita);
    if (this.sinirlar) this.sinirlar.setStyle(() => this.sinirStili(false));
  },

  boyutYenile() {
    if (this.harita) setTimeout(() => { this.harita.invalidateSize(); this.isi?.ciz(); }, 0);
  },

  deger(k) {
    return this.mod === 'simdi' ? k.simdi.european_aqi : k.bugunMax;
  },

  ciz(turkiye) {
    if (!this.katman || !turkiye) return;
    this.katman.clearLayers();
    this.isi.ciz();
    const z = turkiye[0].simdi.time;
    document.getElementById('harita-zaman').textContent = this.mod === 'simdi'
      ? `Saat ${saatYaz(z)} itibarıyla · 81 il`
      : `${kisaTarih(z.slice(0, 10))} günü boyunca beklenen en yüksek değer · 81 il`;

    const favoriler = Favoriler.liste();
    for (const k of turkiye) {
      const v = this.deger(k);
      const s = seviye(v);
      const secili = k.il.plaka === this.seciliPlaka ? ' secili' : '';
      const favori = favoriler.includes(k.il.plaka) ? ' favori' : '';
      const isaretIkonu = L.divIcon({
        className: 'isaret-sarici',
        html: `<div class="isaret${secili}${favori}" style="--r:${s.renk};--y:${s.yazi}">${fmt(v)}</div>`,
        iconSize: [30, 30],
        iconAnchor: [15, 15],
      });
      L.marker([k.il.lat, k.il.lon], { icon: isaretIkonu, riseOnHover: true, alt: `${k.il.ad}: ${s.ad}` })
        .bindTooltip(`<strong>${k.il.ad}</strong><br><span class="ik-satir">${ikon(s.ikon)} ${s.ad} · ${fmt(v)}</span>`, { direction: 'top', offset: [0, -14] })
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
      panel.querySelector('[data-eylem="favori"]').addEventListener('click', () => {
        if (!Favoriler.degistir(il.plaka)) {
          const uyari = panel.querySelector('.favori-uyari');
          uyari.hidden = false;
          return;
        }
        this.detayGoster(il);
      });
      this.miniGrafik(d);
    } catch (e) {
      panel.innerHTML = `<div class="bos"><div class="bos-ikon">${ikon('uyari')}</div>${il.ad} verisi alınamadı.<br><small>${e.message}</small></div>`;
    }
  },

  detayKapat() {
    this.seciliPlaka = null;
    this.ciz(App.durum.turkiye);
    document.getElementById('il-detay').innerHTML = this.bosPanel();
  },

  bosPanel() {
    return `<div class="bos"><div class="bos-ikon">${ikon('tikla')}</div>Detaylı bilgi için haritadan bir ile tıkla.</div>`;
  },

  kirleticiHtml(k, simdi, baskin) {
    const m = KIRLETICILER[k];
    const a = KIRLETICI_ACIKLAMALARI[k];
    const v = simdi[k];
    const alt = m.endeks ? simdi[altEndeks(k)] : null;
    const as = seviye(alt);
    const kat = v != null ? v / m.dso : null;
    const genislik = m.endeks ? Math.min(100, alt ?? 0) : Math.min(100, (kat ?? 0) * 50);
    const renk = m.endeks ? as.renk : 'var(--soluk)';
    const dsoNotu = kat != null && kat > 1
      ? `<span class="dso-asim">DSÖ sınırının ${fmt(kat, 1)} katı</span>`
      : (kat != null ? '<span class="dso-iyi">DSÖ sınırının altında</span>' : '');
    const seviyeHap = m.endeks
      ? `<span class="seviye-hap kucuk-hap" style="--r:${as.renk};--y:${as.yazi}">${as.ad}</span>`
      : '';

    return `
      <details class="kirletici${k === baskin ? ' baskin' : ''}">
        <summary>
          <div class="k-ad"><strong>${m.kisa}${k === baskin ? ' <span class="baskin-etiket">ana kirletici</span>' : ''}</strong><small>${m.ad}</small></div>
          <div class="k-cubuk"><span style="width:${genislik}%;background:${renk}"></span></div>
          <div class="k-deger">${fmt(v, 1)} <small>µg/m³</small>${dsoNotu}</div>
          <span class="k-ok" aria-hidden="true">${ikon('ok')}</span>
        </summary>
        <div class="k-aciklama">
          ${seviyeHap ? `<p class="k-seviye">Şu anki seviye: ${seviyeHap}</p>` : ''}
          <h4>${ikon('ara')} Nedir?</h4>
          <p>${a.nedir}</p>
          <h4>${ikon('fabrika')} Nereden gelir?</h4>
          <ul>${a.kaynaklar.map(x => `<li>${x}</li>`).join('')}</ul>
          <h4>${ikon('nabiz')} Sağlığa etkisi</h4>
          <p>${a.etki}</p>
          <h4>${ikon('kalkan')} Ne yapmalı?</h4>
          <p>${a.oneri}</p>
          <p class="k-dso">DSÖ günlük rehber değeri: <b>${fmt(m.dso)} µg/m³</b></p>
        </div>
      </details>`;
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
    const favoriMi = Favoriler.varMi(il.plaka);

    return `
      <div class="detay-ust">
        <div>
          <h2>${il.ad}</h2>
          <p class="alt">${il.bolge} Bölgesi · Saat ${saatYaz(simdi.time)}</p>
          <button class="favori-btn${favoriMi ? ' aktif' : ''}" data-eylem="favori" title="${favoriMi ? 'Favorilerden çıkar' : 'Favorilere ekle'}">
            ${favoriMi ? ikon('yildiz', 'dolu') + ' Favorilerde' : ikon('yildiz') + ' Favorilere ekle'}
          </button>
        </div>
        <button class="ikon-btn kucuk" data-eylem="kapat" title="Kapat" aria-label="Kapat">${ikon('kapat')}</button>
      </div>
      <p class="favori-uyari" hidden>En fazla ${Favoriler.EN_FAZLA} favori seçebilirsin. Önce favorilerden birini çıkar.</p>
      <div class="detay-ozet">
        <div class="buyuk-aqi" style="--r:${s.renk};--y:${s.yazi}">
          <span>${fmt(simdi.european_aqi)}</span><small>AQI</small>
        </div>
        <div>
          <div class="seviye-ad">${ikon(s.ikon)} ${s.ad}</div>
          <div class="alt">Bugün en düşük <b>${fmt(minV)}</b> (${minSaat}), en yüksek <b>${fmt(maxV)}</b> (${maxSaat})</div>
          ${baskin ? `<div class="alt">Ana kirletici: <b>${KIRLETICILER[baskin].kisa}</b> (${KIRLETICILER[baskin].ad.toLocaleLowerCase('tr-TR')})</div>` : ''}
        </div>
      </div>
      <h3 class="ara-baslik">Kirleticiler</h3>
      <p class="k-yardim">Ayrıntı için bir kirleticiye dokun. <b>µg/m³</b>: bir metreküp havadaki kirletici miktarı (mikrogram).
        <b>DSÖ sınırı</b>: Dünya Sağlık Örgütü'nün sağlık için önerdiği günlük üst değer.</p>
      <div class="kirleticiler">${KIRLETICI_ANAHTARLARI.map(k => this.kirleticiHtml(k, simdi, baskin)).join('')}</div>
      ${simdi.dust > 20 ? `<p class="not">${ikon('toz')} Çöl tozu: <b>${fmt(simdi.dust)} µg/m³</b></p>` : ''}
      <h3 class="ara-baslik">Bugün saat saat</h3>
      <div class="mini-grafik"><canvas id="mini-grafik"></canvas></div>
      <div class="detay-butonlar">
        ${sehrimMi ? `<span class="rozet-sehrim">${ikon('konum')} Şehrin</span>` : `<button class="btn" data-eylem="sehrim">${ikon('konum')} Şehrim yap</button>`}
        <button class="btn birincil" data-eylem="tahmin">${ikon('grafik')} 5 günlük tahmin</button>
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
