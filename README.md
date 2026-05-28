# 👻 LinkedIn Ghost Job Detector

LinkedIn iş ilanlarını tarayıp **hayalet ilan (ghost job)** olma olasılığını ölçen bir Chrome/Edge eklentisi (Manifest V3).

Hayalet ilan = şirketin aktif olarak işe almadığı halde açık tuttuğu ilanlar: CV havuzu oluşturma, marka görünürlüğü, sürekli açık "evergreen" pozisyonlar, çok eski / tekrar yayınlanan, muğlak ve kişiselleştirilmemiş ilanlar.

## Nasıl çalışır

İki katmanlı analiz:

1. **Kural tabanlı (heuristic) — varsayılan, ücretsiz, anında**

   Veriler iki kaynaktan alınır: render edilmiş DOM **ve** sayfaya gömülü LinkedIn
   voyager JSON modeli. JSON'daki **mutlak timestamp'ler** (`listedAt`,
   `originalListedAt`, `expireAt`, `closedAt`, `repostedJob`) "3 hafta önce" gibi
   göreli metinlerden çok daha güvenilirdir; varsa onlar tercih edilir.

   Ghost olasılığını **artıran** sinyaller:
   - İlan yaşı (`listedAt`'ten kesin hesap; 8+ / 22+ / 45+ gün eşikleri)
   - Yeniden yayınlanma (`repostedJob` bayrağı veya `originalListedAt` farkı)
   - Süresi dolmuş (`expireAt` geçmiş) ya da kapanmış (`closedAt`/`jobState`) ama hâlâ listede
   - Yüksek başvuru sayısına rağmen hâlâ açık olması
   - "Sürekli alım / yetenek havuzu" (evergreen) ifadeleri
   - Klişe/buzzword yoğunluğu ("dinamik ekip", "rockstar", "fast-paced"…)
   - Maaş bilgisinin olmaması, çok kısa / muğlak açıklama

   Ghost olasılığını **azaltan** (canlı ilan) sinyaller:
   - "Başvuranları aktif olarak inceleme" rozeti
   - İlanı yayınlayan kişinin belli olması / işe alım ekibinin ulaşılabilir olması

   Her sinyal puanlanır (pozitif sinyaller negatif puanla), toplam **0–100 ghost skoru**
   üretilir ve gerekçeleriyle gösterilir.

2. **AI (opsiyonel) — OpenAI**
   - "🤖 AI ile derin analiz" butonuna basınca ilan metni OpenAI'a gönderilir,
     model metni anlamlandırarak skor + kısa Türkçe özet döndürür.
   - API anahtarı **yoksa eklenti yine tam çalışır** (sadece kural tabanlı).

## Kurulum

1. `chrome://extensions` (veya `edge://extensions`) adresini aç.
2. Sağ üstten **Geliştirici modu**'nu aç.
3. **Paketlenmemiş öğe yükle** → bu klasörü (`linkedin-ghost-job-detector`) seç.
4. Bir LinkedIn iş ilanı aç (`linkedin.com/jobs/...`). Skor kartı sağ üstte belirir.

## AI'yı etkinleştirme (opsiyonel)

1. Eklenti simgesine tıkla → **⚙️ Ayarlar**.
2. [OpenAI API anahtarını](https://platform.openai.com/api-keys) yapıştır, modeli seç, **Kaydet**.
3. Sayfadaki karttan veya popup'tan AI analizini çalıştır.
   - "Her ilanda otomatik AI analizi yap" kutusunu işaretlersen her ilan açılışında otomatik çalışır.

> Anahtar yalnızca senin tarayıcında `chrome.storage.local` içinde saklanır, hiçbir yere gönderilmez.
> AI çağrıları OpenAI hesabını faturalandırır; maliyeti düşürmek için `gpt-4o-mini` varsayılandır.

## Dosya yapısı

```
manifest.json          # MV3 tanımı, izinler
src/scraper.js         # LinkedIn DOM'undan veri çıkarma (TR + EN)
src/analyzer.js        # Kural tabanlı skorlama
src/ui.js              # Sayfaya enjekte edilen skor kartı
src/content.js         # Akış yönetimi + SPA navigasyon izleme
src/background.js       # OpenAI API çağrısı (service worker)
popup/                 # Sonuç özeti + ayarlar arayüzü
styles/badge.css       # Kart stilleri
```

## Notlar & sınırlamalar

- **LinkedIn DOM'u sık değişir.** Selector'lar esnek ve metin/regex yedeklemeli yazıldı; yine de
  bir gün veri çekilemezse `src/scraper.js` içindeki selector listelerini güncellemek gerekebilir.
- Repost **sayısı** LinkedIn arayüzünde güvenilir şekilde yer almadığından, repost yalnızca
  **var/yok** olarak tespit edilir.
- Skor bir **olasılık tahminidir**, kesin hüküm değildir. Karar verirken gerekçeleri de değerlendir.
