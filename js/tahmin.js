'use strict';

// 2. sekme: Seçili il için 5 günlük tahmin.
const Tahmin = {
  secim: 'european_aqi',

  render(d) {
    const { il, simdi, saatlik } = d;
    const bugun = simdi.time.slice(0, 10);
    const gunler = tamGunler(saatlik);
    const ni = simdiIndeksi(saatlik.time, simdi.time);

    document.getElementById('tahmin-il').textContent = `${il.ad} · ${il.bolge} Bölgesi`;
    document.getElementById('gun-kartlari').innerHTML = gunler.map(g => this.gunKarti(g, saatlik, bugun)).join('');
    this.cipler(d);
    this.grafik(d, ni);
    this.isiSeridi(gunler, saatlik, bugun, ni);
  },

  gunKarti(g, saatlik, bugun) {
    const degerler = g.idx.map(i => saatlik.european_aqi[i]);
    const ort = ortalama(degerler), max = enBuyuk(degerler), min = enKucuk(degerler);
    const s = seviye(ort);
    const sMax = seviye(max);

    // Günün baskın kirleticisi: alt endeks ortalaması en yüksek olan.
    let baskin = null, enYuksek = -1;
    for (const k of ENDEKS_KIRLETICILERI) {
      const o = ortalama(g.idx.map(i => saatlik[altEndeks(k)][i]));
      if (o != null && o > enYuksek) { enYuksek = o; baskin = k; }
    }

    return `
      <div class="gun-karti" style="--r:${s.renk};--y:${s.yazi}">
        <div class="gun-ust">
          <strong>${gunAdi(g.tarih, bugun)}</strong>
          <small>${kisaTarih(g.tarih)}</small>
        </div>
        <div class="gun-emoji">${ikon(s.ikon)}</div>
        <div class="gun-seviye">${s.ad}</div>
        <div class="gun-deger">Ort. <b>${fmt(ort)}</b></div>
        <div class="gun-aralik">
          <span>↓ ${fmt(min)}</span>
          <span style="color:${sMax.indeks >= 3 ? sMax.renk : 'inherit'}">↑ ${fmt(max)}</span>
        </div>
        ${baskin ? `<div class="gun-kirletici">${KIRLETICILER[baskin].kisa}</div>` : ''}
      </div>`;
  },

  cipler(d) {
    const kutu = document.getElementById('tahmin-cipler');
    const secenekler = [['european_aqi', 'AQI'], ...KIRLETICI_ANAHTARLARI.map(k => [k, KIRLETICILER[k].kisa])];
    kutu.innerHTML = secenekler
      .map(([k, ad]) => `<button class="cip${k === this.secim ? ' aktif' : ''}" data-k="${k}">${ad}</button>`).join('');
    const m = KIRLETICILER[this.secim];
    document.getElementById('cip-aciklama').innerHTML = this.secim === 'european_aqi'
      ? ikon('bilgi') + ' <b>AQI (Hava Kalitesi Endeksi)</b>: Tüm kirleticileri tek bir sayıda özetler. 0–20 iyi, 60 üzeri kötü. Kirleticileri ayrı ayrı görmek için yukarıdan seç.'
      : `<span>${ikon('bilgi')}</span> <b>${m.kisa} (${m.ad})</b>: ${KIRLETICI_ACIKLAMALARI[this.secim].nedir} Kesikli kırmızı çizgi, DSÖ'nün önerdiği günlük üst sınır.`;
    kutu.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
      this.secim = b.dataset.k;
      this.cipler(d);
      this.grafik(d, simdiIndeksi(d.saatlik.time, d.simdi.time));
    }));
  },

  grafik(d, ni) {
    const canvas = document.getElementById('tahmin-grafik');
    if (!window.Chart) return;
    Grafik.yokEt(canvas);
    const r = Grafik.renkler();
    const { saatlik, simdi } = d;
    const bugun = simdi.time.slice(0, 10);
    const aqiMi = this.secim === 'european_aqi';
    const degerler = saatlik[this.secim];
    const m = KIRLETICILER[this.secim];

    const veriSetleri = [{
      label: aqiMi ? 'Hava kalitesi endeksi' : `${m.kisa} (µg/m³)`,
      data: degerler,
      borderColor: r.vurgu,
      borderWidth: 2.5,
      pointRadius: 0,
      pointHoverRadius: 4,
      tension: 0.3,
      spanGaps: true,
      fill: !aqiMi,
      backgroundColor: r.vurgu + '22',
      segment: aqiMi ? { borderColor: c => seviye(c.p1.parsed.y).renk } : undefined,
    }];
    if (!aqiMi) {
      veriSetleri.push({
        label: `DSÖ rehber değeri (${fmt(m.dso)})`,
        data: degerler.map(() => m.dso),
        borderColor: '#ff5050',
        borderDash: [6, 5],
        borderWidth: 1.5,
        pointRadius: 0,
        fill: false,
      });
    }

    const maxV = enBuyuk(degerler) ?? 0;
    new Chart(canvas, {
      type: 'line',
      data: { labels: saatlik.time, datasets: veriSetleri },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 400 },
        interaction: { mode: 'index', intersect: false },
        layout: { padding: { top: 16 } },
        plugins: {
          legend: { display: !aqiMi, labels: { boxWidth: 14, usePointStyle: true } },
          tooltip: {
            callbacks: {
              title: ([c]) => `${gunAdi(c.label.slice(0, 10), bugun)} ${saatYaz(c.label)}`,
              label: c => c.datasetIndex === 0
                ? (aqiMi ? ` AQI ${fmt(c.parsed.y)} · ${seviye(c.parsed.y).ad}` : ` ${m.kisa}: ${fmt(c.parsed.y, 1)} µg/m³`)
                : ` DSÖ sınırı: ${fmt(c.parsed.y)}`,
            },
          },
          seviyeBantlari: { aktif: aqiMi },
          simdiCizgisi: { indeks: ni, renk: r.metin },
        },
        scales: {
          x: {
            grid: { color: c => (saatlik.time[c.index]?.endsWith('T00:00') ? r.cizgi : 'transparent') },
            ticks: {
              autoSkip: false,
              maxRotation: 0,
              callback(_v, i) {
                const z = saatlik.time[i];
                const g = this.chart.width;
                const adim = g < 440 ? 24 : g < 700 ? 12 : 6;
                const saat = Number(z.slice(11, 13));
                if (saat % adim !== 0) return null;
                return saat === 0 ? kisaGun(z.slice(0, 10)) : saatYaz(z);
              },
            },
          },
          y: {
            beginAtZero: true,
            max: aqiMi ? Math.max(100, Math.ceil(maxV / 20) * 20) : undefined,
            suggestedMax: aqiMi ? undefined : Math.max(m.dso * 1.2, maxV * 1.1),
            ticks: { maxTicksLimit: 6 },
          },
        },
      },
    });
  },

  isiSeridi(gunler, saatlik, bugun, ni) {
    const basliklar = Array.from({ length: 24 }, (_, s) =>
      `<div class="isi-saat">${s % 3 === 0 ? String(s).padStart(2, '0') : ''}</div>`).join('');

    const satirlar = gunler.map(g => {
      const hucreler = Array.from({ length: 24 }, (_, s) => {
        const i = g.idx.find(j => Number(saatlik.time[j].slice(11, 13)) === s);
        if (i == null) return '<div class="isi-hucre bos-hucre"></div>';
        const v = saatlik.european_aqi[i];
        const sv = seviye(v);
        const gecmis = i < ni ? ' gecmis' : '';
        const simdi = i === ni ? ' simdi' : '';
        return `<div class="isi-hucre${gecmis}${simdi}" style="background:${sv.renk}"
          title="${gunAdi(g.tarih, bugun)} ${saatYaz(saatlik.time[i])} · ${fmt(v)} (${sv.ad})"></div>`;
      }).join('');
      return `<div class="isi-gun">${gunAdi(g.tarih, bugun)}</div>${hucreler}`;
    }).join('');

    document.getElementById('isi-seridi').innerHTML =
      `<div class="isi-tablo"><div></div>${basliklar}${satirlar}</div>
       <div class="lejant satir-ici">${SEVIYELER.map(s => `<span><i style="background:${s.renk}"></i>${s.ad}</span>`).join('')}</div>`;
  },
};
