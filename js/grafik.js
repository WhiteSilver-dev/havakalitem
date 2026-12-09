'use strict';

// Chart.js için ortak ayarlar ve küçük eklentiler.
const Grafik = {
  renkler() {
    const cs = getComputedStyle(document.documentElement);
    const al = ad => cs.getPropertyValue(ad).trim();
    return { metin: al('--metin'), soluk: al('--soluk'), cizgi: al('--cizgi'), vurgu: al('--vurgu'), yuzey: al('--yuzey') };
  },

  yokEt(canvas) {
    const g = Chart.getChart(canvas);
    if (g) g.destroy();
  },

  temaUygula() {
    const r = this.renkler();
    Chart.defaults.color = r.soluk;
    Chart.defaults.borderColor = r.cizgi;
    Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
  },
};

// AQI grafiklerinin arka planına seviye renklerini soluk şeritler olarak çizer.
const seviyeBantlari = {
  id: 'seviyeBantlari',
  beforeDatasetsDraw(chart, _args, ayar) {
    if (!ayar || !ayar.aktif) return;
    const { ctx, chartArea: a, scales: { y } } = chart;
    ctx.save();
    let alt = 0;
    for (const s of SEVIYELER) {
      if (alt >= y.max) break;
      const ust = Math.min(s.sinir, y.max);
      const y1 = y.getPixelForValue(ust);
      const y2 = y.getPixelForValue(alt);
      ctx.globalAlpha = 0.13;
      ctx.fillStyle = s.renk;
      ctx.fillRect(a.left, y1, a.right - a.left, y2 - y1);
      alt = s.sinir;
    }
    ctx.restore();
  },
};

// "Şimdi" anını dikey kesikli çizgiyle gösterir.
const simdiCizgisi = {
  id: 'simdiCizgisi',
  afterDatasetsDraw(chart, _args, ayar) {
    if (!ayar || ayar.indeks == null || ayar.indeks < 0) return;
    const { ctx, chartArea: a, scales: { x } } = chart;
    const px = x.getPixelForValue(ayar.indeks);
    if (px < a.left || px > a.right) return;
    ctx.save();
    ctx.strokeStyle = ayar.renk;
    ctx.fillStyle = ayar.renk;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(px, a.top);
    ctx.lineTo(px, a.bottom);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.font = '600 11px ' + Chart.defaults.font.family;
    ctx.textAlign = 'center';
    ctx.fillText('Şimdi', px, a.top - 4);
    ctx.restore();
  },
};

if (window.Chart) Chart.register(seviyeBantlari, simdiCizgisi);
