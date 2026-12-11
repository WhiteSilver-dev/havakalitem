'use strict';

// Tarayıcı depolaması: gizli sekmede veya engellendiğinde sessizce devre dışı kalır.
const Depo = {
  al(anahtar, varsayilan) {
    try { const v = localStorage.getItem(anahtar); return v ?? varsayilan; } catch { return varsayilan; }
  },
  yaz(anahtar, deger) {
    try { localStorage.setItem(anahtar, deger); } catch { /* yoksay */ }
  },
};

const SEKMELER = ['harita', 'tahmin', 'oneriler', 'ozet'];
const SLOGANLAR = ['Her nefeste bilgi.', 'Şehrinin havasından haberdar ol.', 'Havanın ötesini gör.'];
const YENILEME_ARALIGI = 30 * 60 * 1000;

const App = {
  durum: { turkiye: null, ruzgar: null, detay: null, seciliIl: null, sekme: 'harita' },

  init() {
    this.sloganDondur();
    this.temaBaslat();
    this.sehirSeciciKur();
    this.sekmeleriKur();

    if (!window.L || !window.Chart) {
      this.mesaj('hata', 'Harita veya grafik kütüphanesi yüklenemedi. İnternet bağlantını kontrol edip sayfayı yenile.');
      return;
    }

    Grafik.temaUygula();
    Harita.kur();
    document.getElementById('il-detay').innerHTML = Harita.bosPanel();
    Favoriler.cubukCiz(null);
    document.getElementById('yenile').addEventListener('click', () => this.yukle(true));

    const ilkSekme = location.hash.slice(1);
    this.sekmeAc(SEKMELER.includes(ilkSekme) ? ilkSekme : 'harita', false);
    window.addEventListener('hashchange', () => {
      const s = location.hash.slice(1);
      if (SEKMELER.includes(s) && s !== this.durum.sekme) this.sekmeAc(s, false);
    });

    this.yukle();
    setInterval(() => { if (!document.hidden) this.yukle(true); }, YENILEME_ARALIGI);
  },

  // ---------- Slogan ----------
  sloganDondur() {
    const el = document.getElementById('slogan');
    let i = 0;
    setInterval(() => {
      el.classList.add('gizli');
      setTimeout(() => {
        i = (i + 1) % SLOGANLAR.length;
        el.textContent = SLOGANLAR[i];
        el.classList.remove('gizli');
      }, 400);
    }, 5000);
  },

  // ---------- Tema ----------
  temaBaslat() {
    const kayitli = Depo.al('havakalitem.tema', null);
    if (kayitli === 'acik' || kayitli === 'koyu') document.documentElement.dataset.theme = kayitli === 'koyu' ? 'dark' : 'light';
    this.etkinTemaGuncelle();
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => this.temaDegisti());
    document.getElementById('tema').addEventListener('click', () => {
      const yeni = document.documentElement.dataset.temaEtkin === 'koyu' ? 'acik' : 'koyu';
      document.documentElement.dataset.theme = yeni === 'koyu' ? 'dark' : 'light';
      Depo.yaz('havakalitem.tema', yeni);
      this.temaDegisti();
    });
  },

  etkinTemaGuncelle() {
    const zorunlu = document.documentElement.dataset.theme;
    const koyu = zorunlu ? zorunlu === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
    document.documentElement.dataset.temaEtkin = koyu ? 'koyu' : 'acik';
    document.getElementById('tema').innerHTML = ikon(koyu ? 'gunes' : 'ay');
  },

  temaDegisti() {
    this.etkinTemaGuncelle();
    if (!window.Chart) return;
    Grafik.temaUygula();
    Harita.karoAyarla();
    Harita.ruzgar?.ciz();
    if (Harita.seciliPlaka) {
      const d = detayOnbellegi.get(Harita.seciliPlaka);
      if (d) Harita.miniGrafik(d.veri);
    }
    this.renderAktif();
  },

  // ---------- Şehir seçimi ----------
  sehirSeciciKur() {
    const secici = document.getElementById('sehir-sec');
    const plaka = Number(Depo.al('havakalitem.il', 34));
    this.durum.seciliIl = ILLER.find(i => i.plaka === plaka) || ILLER.find(i => i.plaka === 34);
    this.sehirSecenekleriniDoldur();
    secici.addEventListener('change', () => this.sehirDegistir(Number(secici.value)));
  },

  // Favoriler listenin başında ayrı grup olarak gösterilir.
  sehirSecenekleriniDoldur() {
    const secici = document.getElementById('sehir-sec');
    const sirali = [...ILLER].sort((a, b) => a.ad.localeCompare(b.ad, 'tr'));
    const secenek = i => `<option value="${i.plaka}">${i.ad}</option>`;
    const favoriler = Favoriler.liste().map(p => ILLER.find(i => i.plaka === p));
    secici.innerHTML = favoriler.length
      ? `<optgroup label="★ Favoriler">${favoriler.map(secenek).join('')}</optgroup>`
        + `<optgroup label="Tüm iller">${sirali.map(secenek).join('')}</optgroup>`
      : sirali.map(secenek).join('');
    secici.value = this.durum.seciliIl.plaka;
  },

  favorilerDegisti() {
    this.sehirSecenekleriniDoldur();
    Favoriler.cubukCiz(this.durum.turkiye);
    Harita.ciz(this.durum.turkiye);
    if (this.durum.sekme === 'ozet') this.renderAktif();
  },

  async sehirDegistir(plaka) {
    const il = ILLER.find(i => i.plaka === plaka);
    if (!il) return;
    this.durum.seciliIl = il;
    document.getElementById('sehir-sec').value = plaka;
    Depo.yaz('havakalitem.il', plaka);

    // Harita panelindeki "Şehrim yap" butonunu güncelle.
    if (Harita.seciliPlaka) {
      const d = detayOnbellegi.get(Harita.seciliPlaka);
      if (d) Harita.detayGoster(d.veri.il);
    }

    this.mesaj('yukleniyor', `${il.ad} verileri alınıyor…`);
    try {
      this.durum.detay = await ilDetayGetir(il);
      if (this.durum.seciliIl.plaka !== plaka) return;
      this.mesaj(null);
      this.renderAktif();
    } catch (e) {
      this.mesaj('hata', `${il.ad} verisi alınamadı: ${e.message}`, true);
    }
  },

  // ---------- Sekmeler ----------
  sekmeleriKur() {
    document.querySelectorAll('#sekmeler button').forEach(b =>
      b.addEventListener('click', () => this.sekmeAc(b.dataset.sekme)));
  },

  sekmeAc(ad, hashYaz = true) {
    this.durum.sekme = ad;
    document.querySelectorAll('#sekmeler button').forEach(b => {
      const aktif = b.dataset.sekme === ad;
      b.classList.toggle('aktif', aktif);
      b.setAttribute('aria-selected', aktif);
    });
    document.querySelectorAll('.sekme').forEach(s => s.classList.toggle('aktif', s.id === `sekme-${ad}`));
    if (hashYaz) history.replaceState(null, '', `#${ad}`);
    if (ad === 'harita') Harita.boyutYenile();
    window.scrollTo({ top: 0 });
    this.renderAktif();
  },

  renderAktif() {
    const { detay, turkiye, sekme } = this.durum;
    if (!detay) return;
    if (sekme === 'tahmin') Tahmin.render(detay);
    else if (sekme === 'oneriler') Oneriler.render(detay);
    else if (sekme === 'ozet' && turkiye) Ozet.render(turkiye, detay);
  },

  // ---------- Veri ----------
  async yukle(zorla = false) {
    const buton = document.getElementById('yenile');
    buton.classList.add('donuyor');
    if (!this.durum.turkiye) this.mesaj('yukleniyor', 'Hava kalitesi verileri alınıyor…');

    try {
      const detaySozu = ilDetayGetir(this.durum.seciliIl, zorla);
      this.durum.turkiye = await turkiyeGetir();
      Harita.kaydiriciKur(this.durum.turkiye);
      Harita.ciz(this.durum.turkiye);
      this.ruzgarYukle();
      Favoriler.cubukCiz(this.durum.turkiye);
      this.durum.detay = await detaySozu;
      this.mesaj(null);
      this.renderAktif();

      if (zorla && Harita.seciliPlaka) {
        const il = ILLER.find(i => i.plaka === Harita.seciliPlaka);
        await ilDetayGetir(il, true);
        Harita.detayGoster(il);
      } else if (!zorla) {
        // Paylaşılabilir link: ?il=6 → Ankara'nın detayını aç.
        const plaka = Number(new URLSearchParams(location.search).get('il'));
        const il = ILLER.find(i => i.plaka === plaka);
        if (il) Harita.detayGoster(il);
      }
      const z = this.durum.turkiye[0].simdi.time;
      document.getElementById('guncelleme').textContent =
        `Veri saati: ${saatYaz(z)} · Son kontrol: ${new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}`;
    } catch (e) {
      this.mesaj('hata', `Veriler alınamadı: ${e.message}`, true);
    } finally {
      buton.classList.remove('donuyor');
    }
  },

  // Rüzgâr ayrı bir API'den gelir; alınamazsa site normal çalışmaya devam eder.
  async ruzgarYukle() {
    try {
      this.durum.ruzgar = await ruzgarGetir();
      Harita.ruzgar?.ciz();
    } catch (e) {
      console.warn('Rüzgâr verisi alınamadı:', e.message);
    }
  },

  mesaj(tur, metin, tekrarDene = false) {
    const kutu = document.getElementById('durum');
    if (!tur) { kutu.hidden = true; kutu.innerHTML = ''; return; }
    kutu.hidden = false;
    kutu.className = `durum ${tur}`;
    kutu.innerHTML = (tur === 'yukleniyor' ? '<span class="donen"></span>' : ikon('uyari'))
      + `<span>${metin}</span>`
      + (tekrarDene ? '<button class="btn kucuk" id="tekrar">Tekrar dene</button>' : '');
    if (tekrarDene) document.getElementById('tekrar').addEventListener('click', () => this.yukle(true));
  },
};

document.addEventListener('DOMContentLoaded', () => App.init());
