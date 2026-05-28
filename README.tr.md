# 👻 LinkedIn Ghost Job Detector (Beta)

🌐 **[English](./README.md)** · **Türkçe**

> ⚠️ **Beta** — henüz tam olarak hazır değil. LinkedIn arayüzü değiştikçe seçici/parse
> mantığı kırılabilir; geri bildirimler ve PR'lar açıktır.

LinkedIn iş ilanlarını tarayıp **hayalet ilan (ghost job)** olma olasılığını ölçen bir Chrome/Edge eklentisi (Manifest V3). Türkçe ve İngilizce arayüz desteklidir.

Hayalet ilan = şirketin aktif olarak işe almadığı halde açık tuttuğu ilanlar: CV havuzu oluşturma, marka görünürlüğü, sürekli açık "evergreen" pozisyonlar, çok eski / tekrar yayınlanan, muğlak ve kişiselleştirilmemiş ilanlar.

## Nasıl çalışır

İki katmanlı analiz:

1. **Kural tabanlı (heuristic) — varsayılan, ücretsiz, anında**

   Veriler üç kaynaktan, güvenilirlik sırasına göre alınır:

   - **(En iyi) LinkedIn Voyager API yanıtı.** Bir ilan açıldığında LinkedIn'in kendisi
     `/voyager/api/graphql?...JobPostings...` isteğini atar. `interceptor.js` (sayfanın
     MAIN world'ünde) `fetch`/`XHR`'ı yamalayıp bu **temiz, yapısal JSON yanıtını** yakalar
     ve içerik script'ine iletir. Auth/csrf/queryId taklit edilmez — LinkedIn'in kendi
     isteği okunur. Buradan `listedAt`, `originalListedAt`, `expireAt`, `closedAt`,
     `repostedJob`, `jobState`, tam açıklama metni, `suspendReasons`, `posterId` gibi
     **kesin** alanlar gelir.
   - **Gömülü voyager JSON modeli** (sayfa HTML'inde) — API yakalanamazsa yedek.
   - **Render edilmiş DOM** — başvuru sayısı ve "aktif inceleme" rozeti gibi yalnızca
     arayüzde olan sinyaller için; ayrıca son çare yedeği.

   JSON'daki **mutlak timestamp'ler** "3 hafta önce" gibi göreli metinlerden çok daha
   güvenilirdir (kaydetme zamanı/saat dilimi belirsizliği yok); varsa onlar tercih edilir.

   Ghost olasılığını **artıran** sinyaller:
   - `suspendReasons`/`trustReviewDecision` dolu (LinkedIn şüpheli işaretlemiş) — en güçlü
   - İlan yaşı (`listedAt`'ten kesin hesap; 8+ / 22+ / 45+ gün eşikleri)
   - Çok uzun listeleme penceresi (`expireAt - listedAt` > 60/120 gün — sürekli/evergreen alım)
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
src/i18n.js            # TR + EN sözlükleri ve dil yönetimi
src/interceptor.js     # MAIN world — LinkedIn Voyager API yanıtlarını yakalar
src/scraper.js         # Voyager JSON parse + gömülü JSON + DOM kazıma + birleştirme
src/analyzer.js        # Kural tabanlı skorlama (dil-bağımsız sebep nesneleri)
src/ui.js              # Sayfaya enjekte edilen, sürüklenebilir skor kartı
src/content.js         # Akış yönetimi + SPA navigasyon + API mesajlarını dinleme
src/background.js      # OpenAI API çağrısı (service worker)
popup/                 # Sonuç özeti + ayarlar arayüzü
styles/badge.css       # Kart stilleri
```

## Dil

Arayüz Türkçe ve İngilizce'yi destekler. Eklenti simgesi → **⚙️ Ayarlar / Settings** →
**Panel dili / Panel language** seçeneğinden değiştir. Seçim hem sayfadaki kart hem de
popup için anında uygulanır; AI analizinin döneceği dil de buna göre değişir.

## Sınırlamalar & notlar

- **API yakalama Chrome 111+ / güncel Edge gerektirir** (`content_scripts` `world: "MAIN"`).
  Eski sürümlerde API katmanı devre dışı kalır, eklenti gömülü JSON + DOM ile çalışmaya devam eder.
- **LinkedIn DOM'u sık değişir.** Selector'lar esnek ve metin/regex yedeklemeli yazıldı; yine de
  bir gün veri çekilemezse `src/scraper.js` içindeki selector listelerini güncellemek gerekebilir.
  API yakalama bu kırılganlığı büyük ölçüde azaltır (yapısal JSON, class adlarına bağlı değil).
- Repost **sayısı** LinkedIn arayüzünde güvenilir şekilde yer almadığından, repost yalnızca
  **var/yok** olarak tespit edilir.
- Skor bir **olasılık tahminidir**, kesin hüküm değildir. Karar verirken gerekçeleri de değerlendir.

## Katkı

Hata raporu ve PR'lar memnuniyetle karşılanır. Geliştirme akışı:

```bash
git clone <bu-repo>
cd linkedin-ghost-job-detector
# chrome://extensions -> "Paketlenmemiş öğe yükle" -> bu klasör

# Yerel hızlı kontrol (CI'ın yaptığının aynısı)
node -e "JSON.parse(require('fs').readFileSync('manifest.json','utf8'))"
for f in src/*.js popup/popup.js; do node --check "$f"; done
```

Yeni bir dil eklemek için: `src/i18n.js` içindeki `MESSAGES` nesnesine kodu ekle
(örn. `de: { ... }`), tüm anahtarları çevir, `popup/popup.html` içindeki
`<select id="lang">` seçeneklerine bir `<option>` ekle. Başka kod değişikliği gerekmez.

## Lisans

[MIT](./LICENSE).
