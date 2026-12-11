# 🌬️ HavaKalitem

> **Her nefeste bilgi.** Şehrinin havasından haberdar ol. Havanın ötesini gör.

HavaKalitem, Türkiye'nin 81 ili için hava kalitesini gösteren bir web uygulamasıdır.
Anlık değerleri haritada görebilir, önümüzdeki günlerin tahminine bakabilir ve
havaya göre ne yapman gerektiğini öğrenebilirsin.

## ✨ Özellikler

| Sekme | İçerik |
|---|---|
| 🗺️ **Harita** | İl sınırlarıyla Türkiye haritası. Renkler iller arasında yumuşak geçişli bir yüzey olarak boyanır. "Şu an" ve "Bugünün en kötüsü" görünümleri var. Bir ile tıklayınca kirleticiler (PM2.5, PM10, NO₂, O₃, SO₂, CO) açılır: her birinin ne olduğu, nereden geldiği, sağlığa etkisi ve DSÖ sınırlarıyla karşılaştırması. En fazla 3 favori il eklenebilir. Haritanın altındaki zaman kaydırıcısıyla önümüzdeki 5 gün saat saat oynatılabilir; rüzgâr okları rüzgârın yönünü ve gücünü gösterir. |
| 📈 **Tahmin** | Seçili şehir için 4–5 günlük tahmin: gün kartları, kirletici bazında saatlik grafik ve saat saat ısı haritası. |
| 💡 **Öneriler** | O anki havaya göre pencere, spor, maske, hassas gruplar, ev içi ve ulaşım tavsiyeleri. Önümüzdeki 24 saatin en temiz ve en kirli zaman aralıkları, ana kirleticiye ve çöl tozuna özel uyarılar. |
| 📋 **Özet** | Şehrin için tek cümlelik özet. Türkiye ortalaması, seviyelere göre il dağılımı, bölge ortalamaları, en temiz ve en kirli 10 il. |

Ayrıca: açık/koyu tema, telefona uygun tasarım (alt gezinme çubuğu), seçtiğin şehrin hatırlanması,
30 dakikada bir otomatik yenileme ve paylaşılabilir linkler (`?il=6#harita` gibi).

## 🚀 Çalıştırma

Kurulum gerekmez. `index.html` dosyasını tarayıcıda açman yeterli.

İstersen yerel sunucuyla da açabilirsin:

```bash
npx serve .
# veya
python -m http.server
```

## 🛠️ Teknolojiler

- **HTML, CSS ve JavaScript.** Framework yok, derleme adımı yok.
- **[Leaflet](https://leafletjs.com/)**: Harita
- **[Chart.js](https://www.chartjs.org/)**: Grafikler
- **[Open-Meteo Air Quality API](https://open-meteo.com/en/docs/air-quality-api)**: Ücretsiz, anahtar gerektirmeyen hava kalitesi verisi (Copernicus CAMS modeli)

## 📁 Proje yapısı

```
├── index.html        Sayfa iskeleti ve 4 sekme
├── css/style.css     Tasarım, açık/koyu tema, mobil uyum
└── js/
    ├── iller.js      81 ilin koordinatları ve bölgeleri
    ├── ikonlar.js    Sitedeki tüm SVG simgeler
    ├── aqi.js        Seviyeler, kirleticiler ve yardımcı fonksiyonlar
    ├── api.js        Open-Meteo'dan veri çekme
    ├── grafik.js     Ortak grafik ayarları ve eklentileri
    ├── harita.js     1. sekme: Harita ve il detayı
    ├── tahmin.js     2. sekme: 5 günlük tahmin
    ├── oneriler.js   3. sekme: Öneri ve uyarılar
    ├── ozet.js       4. sekme: Özet
    └── app.js        Uygulama durumu, sekmeler, tema
```

## 📏 Hava kalitesi endeksi

Avrupa Hava Kalitesi Endeksi (EAQI) kullanılır:

| Değer | Seviye |
|---|---|
| 0–20 | 🟦 İyi |
| 20–40 | 🟩 Makul |
| 40–60 | 🟨 Orta |
| 60–80 | 🟥 Kötü |
| 80–100 | 🟪 Çok kötü |
| 100+ | ⬛ Aşırı kötü |

## ⚠️ Not

Değerler ölçüm değil, model tahminidir. Resmi istasyon ölçümleri için
[Ulusal Hava Kalitesi İzleme Ağı](https://www.havaizleme.gov.tr/)'na bakabilirsin.
Öneriler genel bilgilendirme amaçlıdır, tıbbi tavsiye yerine geçmez.

Veri: [Open-Meteo](https://open-meteo.com/) / Copernicus Atmosphere Monitoring Service (CC BY 4.0)
İl sınırları: [alpers/Turkey-Maps-GeoJSON](https://github.com/alpers/Turkey-Maps-GeoJSON) (Apache-2.0)
