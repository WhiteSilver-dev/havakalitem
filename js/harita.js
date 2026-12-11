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
    ctx.clip(turkiyeYolu(harita), 'evenodd');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.globalAlpha = 0.82;
    ctx.drawImage(kucuk, 0, 0, gw * ADIM, gh * ADIM);
    ctx.restore();
    tuval.style.opacity = 1;
  },
});

// Türkiye sınırlarının ekrandaki yolu (kırpma ve "nokta içeride mi" testi için).
function turkiyeYolu(harita) {
  const yol = new Path2D();
  for (const f of IL_SINIRLARI.features) {
    for (const poligon of f.geometry.coordinates) {
      for (const halka of poligon) {
        halka.forEach(([lon, lat], j) => {
          const p = harita.latLngToContainerPoint([lat, lon]);
          if (j === 0) yol.moveTo(p.x, p.y); else yol.lineTo(p.x, p.y);
        });
        yol.closePath();
      }
    }
  }
  return yol;
}

// Rüzgâr okları: 81 ilin rüzgârı düzenli bir ızgaraya yayılır, her noktaya
// rüzgârın gittiği yönü gösteren bir ok çizilir. Ok uzunluğu ve kalınlığı hızla artar.
const RuzgarKatmani = window.L && L.Layer.extend({
  initialize(noktalarFn) {
    this.noktalarFn = noktalarFn;
  },

  onAdd(harita) {
    this._harita = harita;
    this._tuval = L.DomUtil.create('canvas', 'ruzgar-tuvali');
    harita.getPane('ruzgarPane').appendChild(this._tuval);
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

    // Rüzgârı doğu (u) ve kuzey (v) bileşenlerine ayır: yön "geldiği" yön olduğu için ters çevrilir.
    const noktalar = this.noktalarFn()
      .filter(n => n.hiz != null && n.yon != null)
      .map(n => {
        const r = n.yon * Math.PI / 180;
        return { p: harita.latLngToContainerPoint([n.lat, n.lon]), u: -Math.sin(r) * n.hiz, v: -Math.cos(r) * n.hiz };
      });
    if (!noktalar.length) { tuval.style.opacity = 1; return; }

    const yol = turkiyeYolu(harita);
    const koyu = document.documentElement.dataset.temaEtkin === 'koyu';
    const ARALIK = boyut.x < 500 ? 44 : 56;

    for (let y = ARALIK / 2; y < boyut.y; y += ARALIK) {
      for (let x = ARALIK / 2; x < boyut.x; x += ARALIK) {
        if (!ctx.isPointInPath(yol, x * oran, y * oran, 'evenodd')) continue;
        let pu = 0, pv = 0, payda = 0;
        for (const n of noktalar) {
          const dx = n.p.x - x, dy = n.p.y - y;
          const w = 1 / (dx * dx + dy * dy + 1);
          pu += w * n.u; pv += w * n.v; payda += w;
        }
        const u = pu / payda, v = pv / payda;
        const hiz = Math.hypot(u, v);
        if (hiz < 1) continue;
        this._ok(ctx, x, y, u / hiz, -v / hiz, hiz, koyu);
      }
    }
    tuval.style.opacity = 1;
  },

  // (dx, dy): ekrandaki birim yön. Ok merkezde durur.
  _ok(ctx, x, y, dx, dy, hiz, koyu) {
    const uzunluk = 12 + Math.min(hiz, 40) / 40 * 18;
    const kalinlik = 1.4 + Math.min(hiz, 40) / 40 * 1.4;
    const bx = x - dx * uzunluk / 2, by = y - dy * uzunluk / 2;
    const ux = x + dx * uzunluk / 2, uy = y + dy * uzunluk / 2;
    const bas = 4 + kalinlik;
    const ciz = () => {
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(ux, uy);
      ctx.moveTo(ux - dx * bas - dy * bas * 0.7, uy - dy * bas + dx * bas * 0.7);
      ctx.lineTo(ux, uy);
      ctx.lineTo(ux - dx * bas + dy * bas * 0.7, uy - dy * bas - dx * bas * 0.7);
      ctx.stroke();
    };
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // Önce kontrast için geniş bir hale, sonra okun kendisi.
    ctx.strokeStyle = koyu ? 'rgba(11, 17, 32, .55)' : 'rgba(255, 255, 255, .75)';
    ctx.lineWidth = kalinlik + 2.5;
    ciz();
    ctx.strokeStyle = koyu ? 'rgba(255, 255, 255, .92)' : 'rgba(15, 23, 42, .82)';
    ctx.lineWidth = kalinlik;
    ciz();
  },
});

const YONLER = ['kuzeyden', 'kuzeydoğudan', 'doğudan', 'güneydoğudan', 'güneyden', 'güneybatıdan', 'batıdan', 'kuzeybatıdan'];
const yonAdi = derece => YONLER[Math.round(derece / 45) % 8];

// 1. sekme: Türkiye haritası ve il detay paneli.
const Harita = {
  harita: null,
  karo: null,
  katman: null,
  isi: null,
  sinirlar: null,
  mod: 'simdi',
  seciliPlaka: null,
  ruzgar: null,
  zamanIdx: null,     // null: şu an; sayı: zaman kaydırıcısında seçilen saatin indeksi
  oynatici: null,

  kur() {
    this.harita = L.map('harita', { minZoom: 4, maxZoom: 11, zoomSnap: 0.25 });
    this.harita.createPane('isiPane').style.zIndex = 350;
    this.harita.createPane('sinirPane').style.zIndex = 420;
    this.harita.createPane('ruzgarPane').style.zIndex = 430;
    this.harita.getPane('ruzgarPane').style.pointerEvents = 'none';
    this.turkiyeyeOdakla();
    this.karoAyarla();

    this.isi = new IsiKatmani(() => (App.durum.turkiye || [])
      .map(k => ({ lat: k.il.lat, lon: k.il.lon, deger: this.deger(k) })));
    this.isi.addTo(this.harita);
    this.sinirlariKur();
    this.ruzgar = new RuzgarKatmani(() => this.ruzgarNoktalari());
    if (Depo.al('havakalitem.ruzgar', '1') === '1') this.ruzgar.addTo(this.harita);
    this.katman = L.layerGroup().addTo(this.harita);
    this.zamanKontrolleriniKur();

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
      if (this.mod === 'bugun') { this.durdur(); this.zamanIdx = null; this.kaydiriciGuncelle(); }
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
          return `<strong>${il.ad}</strong><br><span class="ik-satir">${ikon(s.ikon)} ${s.ad} · ${fmt(v)}</span>${this.ruzgarMetni(il.plaka)}`;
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
    if (this.mod === 'bugun') return k.bugunMax;
    return this.zamanIdx == null ? k.simdi.european_aqi : k.aqi[this.zamanIdx];
  },

  // Seçili saatin zaman metni (örn. 2026-12-12T15:00).
  seciliZaman(turkiye) {
    return this.zamanIdx == null ? turkiye[0].simdi.time : turkiye[0].saatler[this.zamanIdx];
  },

  // ---------- Rüzgâr ----------
  ruzgarNoktalari() {
    const r = App.durum.ruzgar, t = App.durum.turkiye;
    if (!r || !t) return [];
    const zaman = this.zamanIdx == null ? t[0].simdi.time : t[0].saatler[this.zamanIdx];
    // Rüzgâr saatlik geldiği için anlık zamanı saat başına yuvarla.
    const i = r.zamanIndeks.get(zaman.slice(0, 13) + ':00');
    if (i == null) return [];
    return r.iller.map(x => ({ lat: x.il.lat, lon: x.il.lon, hiz: x.hiz[i], yon: x.yon[i] }));
  },

  ruzgarMetni(plaka) {
    const n = this.ruzgarNoktalari().find((_, i) => ILLER[i].plaka === plaka);
    if (!n || n.hiz == null) return '';
    return `<br><span class="ik-satir ruzgar-satir">${ikon('ruzgar')} Rüzgâr ${yonAdi(n.yon)} ${fmt(n.hiz)} km/sa</span>`;
  },

  ruzgarAcKapa() {
    const acik = this.harita.hasLayer(this.ruzgar);
    if (acik) this.harita.removeLayer(this.ruzgar); else this.ruzgar.addTo(this.harita);
    Depo.yaz('havakalitem.ruzgar', acik ? '0' : '1');
    document.getElementById('ruzgar-btn').classList.toggle('aktif', !acik);
    document.getElementById('ruzgar-lejant').hidden = acik;
  },

  // ---------- Zaman kaydırıcısı ----------
  zamanKontrolleriniKur() {
    const kaydirici = document.getElementById('zaman-kaydirici');
    kaydirici.addEventListener('input', () => {
      this.durdur();
      this.zamanSec(Number(kaydirici.value));
    });
    document.getElementById('zaman-oynat').addEventListener('click', () => (this.oynatici ? this.durdur() : this.oynat()));
    document.getElementById('zaman-simdi').addEventListener('click', () => { this.durdur(); this.zamanSec(null); });
    const ruzgarBtn = document.getElementById('ruzgar-btn');
    ruzgarBtn.classList.toggle('aktif', this.harita.hasLayer(this.ruzgar));
    document.getElementById('ruzgar-lejant').hidden = !this.harita.hasLayer(this.ruzgar);
    ruzgarBtn.addEventListener('click', () => this.ruzgarAcKapa());
    this.oynatButonu(false);
  },

  // Veri gelince kaydırıcının sınırlarını, gün işaretlerini ve renk şeridini hazırlar.
  kaydiriciKur(turkiye) {
    const zamanlar = turkiye[0].saatler;
    this.zamanBas = simdiIndeksi(zamanlar, turkiye[0].simdi.time);
    let son = zamanlar.length - 1;
    while (son > this.zamanBas && turkiye.some(k => k.aqi[son] == null)) son--;
    this.zamanSon = son;
    if (this.zamanIdx != null && (this.zamanIdx <= this.zamanBas || this.zamanIdx > son)) this.zamanIdx = null;

    const kaydirici = document.getElementById('zaman-kaydirici');
    kaydirici.min = this.zamanBas;
    kaydirici.max = son;

    // Şerit: her saatin Türkiye ortalaması rengiyle boyanır, nerede kirlilik arttığı bir bakışta görünür.
    const toplam = son - this.zamanBas || 1;
    const duraklar = [];
    for (let i = this.zamanBas; i <= son; i++) {
      const ort = ortalama(turkiye.map(k => k.aqi[i]));
      duraklar.push(`${seviye(ort).renk} ${((i - this.zamanBas) / toplam * 100).toFixed(2)}%`);
    }
    kaydirici.style.setProperty('--serit', `linear-gradient(90deg, ${duraklar.join(', ')})`);

    // Gün etiketleri: her gece yarısında bir çizgi ve günün kısa adı.
    const bugun = turkiye[0].simdi.time.slice(0, 10);
    const etiketler = [];
    for (let i = this.zamanBas + 1; i <= son; i++) {
      if (zamanlar[i].endsWith('T00:00')) {
        const yuzde = (i - this.zamanBas) / toplam * 100;
        etiketler.push(`<span style="left:${yuzde}%">${gunAdi(zamanlar[i].slice(0, 10), bugun)}</span>`);
      }
    }
    document.getElementById('zaman-gunler').innerHTML = etiketler.join('');
    this.kaydiriciGuncelle();
  },

  kaydiriciGuncelle() {
    const t = App.durum.turkiye;
    if (!t) return;
    const kaydirici = document.getElementById('zaman-kaydirici');
    kaydirici.value = this.zamanIdx ?? this.zamanBas;
    const z = this.seciliZaman(t);
    const bugun = t[0].simdi.time.slice(0, 10);
    document.getElementById('zaman-etiket').textContent = this.zamanIdx == null
      ? `Şu an · ${saatYaz(z)}`
      : `${gunAdi(z.slice(0, 10), bugun)} ${saatYaz(z)}`;
    document.getElementById('zaman-simdi').hidden = this.zamanIdx == null;
    document.getElementById('zaman-cubugu').classList.toggle('pasif', this.mod === 'bugun');
  },

  zamanSec(idx) {
    if (idx != null && idx <= this.zamanBas) idx = null;
    this.zamanIdx = idx;
    if (this.mod !== 'simdi') {
      this.mod = 'simdi';
      document.querySelectorAll('#harita-mod button').forEach(b => b.classList.toggle('aktif', b.dataset.mod === 'simdi'));
    }
    this.kaydiriciGuncelle();
    // Kaydırırken çok sık çizim yapmamak için kareye bir kez çiz.
    if (this._kare) return;
    this._kare = requestAnimationFrame(() => {
      this._kare = null;
      this.ciz(App.durum.turkiye);
      Favoriler.cubukCiz(App.durum.turkiye);
    });
  },

  oynat() {
    if (!App.durum.turkiye) return;
    if (this.zamanIdx == null || this.zamanIdx >= this.zamanSon) this.zamanSec(this.zamanBas + 1);
    this.oynatButonu(true);
    this.oynatici = setInterval(() => {
      const sonraki = (this.zamanIdx ?? this.zamanBas) + 1;
      if (sonraki > this.zamanSon) { this.durdur(); return; }
      this.zamanSec(sonraki);
    }, 280);
  },

  durdur() {
    clearInterval(this.oynatici);
    this.oynatici = null;
    this.oynatButonu(false);
  },

  oynatButonu(oynuyor) {
    const b = document.getElementById('zaman-oynat');
    b.innerHTML = ikon(oynuyor ? 'duraklat' : 'oynat', 'dolu-ikon');
    b.setAttribute('aria-label', oynuyor ? 'Duraklat' : 'Oynat');
    b.title = oynuyor ? 'Duraklat' : '5 günü oynat';
  },

  ciz(turkiye) {
    if (!this.katman || !turkiye) return;
    this.katman.clearLayers();
    this.isi.ciz();
    this.ruzgar?.ciz();
    const z = this.seciliZaman(turkiye);
    const bugunTarih = turkiye[0].simdi.time.slice(0, 10);
    document.getElementById('harita-zaman').textContent = this.mod === 'simdi'
      ? (this.zamanIdx == null
        ? `Saat ${saatYaz(z)} itibarıyla · 81 il`
        : `Tahmin: ${gunAdi(z.slice(0, 10), bugunTarih)} ${saatYaz(z)} · 81 il`)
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
        .bindTooltip(() => `<strong>${k.il.ad}</strong><br><span class="ik-satir">${ikon(s.ikon)} ${s.ad} · ${fmt(v)}</span>${this.ruzgarMetni(k.il.plaka)}`, { direction: 'top', offset: [0, -14] })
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
