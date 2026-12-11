'use strict';

// En fazla 3 favori il. Tarayıcıda saklanır.
const Favoriler = {
  EN_FAZLA: 3,
  ANAHTAR: 'havakalitem.favoriler',

  liste() {
    try {
      const v = JSON.parse(Depo.al(this.ANAHTAR, '[]'));
      return Array.isArray(v) ? v.filter(p => ILLER.some(i => i.plaka === p)).slice(0, this.EN_FAZLA) : [];
    } catch {
      return [];
    }
  },

  varMi(plaka) {
    return this.liste().includes(plaka);
  },

  // Favoriye ekler ya da çıkarır. Doluysa false döner.
  degistir(plaka) {
    const l = this.liste();
    if (l.includes(plaka)) {
      Depo.yaz(this.ANAHTAR, JSON.stringify(l.filter(p => p !== plaka)));
    } else {
      if (l.length >= this.EN_FAZLA) return false;
      Depo.yaz(this.ANAHTAR, JSON.stringify([...l, plaka]));
    }
    App.favorilerDegisti();
    return true;
  },

  // Haritanın üstündeki hızlı erişim çubuğu.
  cubukCiz(turkiye) {
    const kutu = document.getElementById('favori-cubugu');
    const l = this.liste();
    if (!l.length) {
      kutu.innerHTML = `<span class="favori-ipucu">${ikon('yildiz')} Favori il eklemek için haritadan bir ile tıkla, sonra <b>Favorilere ekle</b> butonuna bas (en fazla 3).</span>`;
      return;
    }
    kutu.innerHTML = `<span class="favori-baslik">${ikon('yildiz', 'dolu')} Favorilerim</span>` + l.map(p => {
      const il = ILLER.find(i => i.plaka === p);
      const k = turkiye?.find(x => x.il.plaka === p);
      const v = k ? Harita.deger(k) : null;
      const s = seviye(v);
      return `
        <button class="favori-cip" data-plaka="${p}">
          <span>${il.ad}</span>
          <span class="seviye-hap" style="--r:${s.renk};--y:${s.yazi}">${fmt(v)}</span>
        </button>`;
    }).join('');
    kutu.querySelectorAll('.favori-cip').forEach(b => b.addEventListener('click', () => {
      Harita.detayGoster(ILLER.find(i => i.plaka === Number(b.dataset.plaka)));
    }));
  },
};
