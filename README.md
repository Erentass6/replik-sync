# Replik

**[Replik’i tarayıcıda deneyin](https://erenvelitas.com/replik-sync/)**

Replik, bir videoyla uyuşmayan SRT altyazılarının zamanlarını tarayıcıda düzeltir. Bir ders kaydında ilk cümle 1,5 saniye, son cümle 3 saniye erken görünüyorsa ikisini de aynı miktarda kaydırmak sorunu çözmez. İki repliğin doğru başlangıcını işaretleyerek aradaki tüm satırları orantılı biçimde taşıyabilirsiniz.

![Örnek vapur sahnesinde altı altyazının kaynak ve yeni zamanları. İlk satır 1,5 saniye, son satır 3 saniye ileri taşınıyor.](docs/iki-nokta.png)

## Kurulum ve ilk deneme

Depoyu ZIP olarak indirin, arşivi açın ve `index.html` dosyasını güncel bir tarayıcıda çalıştırın. Sunucu ve derleme gerekmez.

1. **Örneği yükle** ile sessiz vapur sahnesini açın. Örnek ilk açılışta da hazırdır.
2. Oynatıcı 6. saniyede durur. **Önce** seçildiğinde ilk satır bitmiştir. **Sonra** seçildiğinde “Son vapur kalkıyor.” hâlâ görünür.
3. **İki nokta** ayarında ilk satırın başlangıcı 2 saniyeden 3,5 saniyeye, son satırınki 27 saniyeden 30 saniyeye gelir. İkinci satır 9,118 saniyede başlar.
4. **Altyazıyı indir** ile düzeltilmiş SRT dosyasını alın. **SRT aç** ile dosyayı tekrar yükleyin. Artık bu yeni zamanlar kaynak sütununda görünür.

## Kendi kaydınızla çalışma

- **SRT aç** ile altyazıyı, **Video aç** ile isterseniz yerel videoyu seçin. Dosyaları sayfaya tek tek de bırakabilirsiniz. Video ve altyazı seçili sekmede işlenir. Uygulama dosyaları bir sunucuya göndermez.
- **Sabit kayma** tüm satırların başlangıç ve bitişine aynı süreyi ekler. Altyazı geç çıkıyorsa eksi, erken çıkıyorsa artı değer kullanın. Adım düğmeleri 100 ms değiştirir.
- **İki nokta** için baştan ve sondan iki ayrı replik seçin. Konuşma başlarken videoyu durdurup ilgili hedef simgesine basın. Zaman çizgisinde sağ ve sol oklar 100 ms hareket eder. Saati elle de yazabilirsiniz.
- Replik aramasıyla metni bulun, satıra basıp o ana gidin veya kalem simgesiyle metni düzeltin. **Sıfırla** zamanları geri alır ve metin düzenlemelerini korur.
- **Önce** ve **Sonra** yalnızca önizlemeyi değiştirir. İndirme, seçtiğiniz zaman ayarını kullanır. SRT biçim etiketlerini korur. WebVTT çıktısı temel biçim etiketlerini çıkarır ve metni kaçış karakterleriyle yazar.

![Tarayıcıda açılan sentetik Satürn videosu. Üç altyazı bir saniye ileri alınmış, WebVTT seçili.](docs/sabit-kayma.png)

## Hesap ve sınırlar

İki kaynak zamanı `a, b`, bunların hedefleri `A, B` ise her başlangıç ve bitiş için `A + (t − a) × (B − A) / (b − a)` uygulanır. Noktaların dışındaki satırlar da aynı kuralla taşınır. Kaynak zamanlar sabit tutulur, sonuç en yakın milisaniyeye yuvarlanır.

- UTF-8 kodlu, zaman sıralı, en çok 2 MB ve 10.000 blokluk standart SRT dosyaları desteklenir. Her bloğun zaman satırı ve metni olmalı, bloklar boş satırla ayrılmalıdır. Çıktı blokları yeniden numaralanır.
- İki nokta yöntemi doğrusal kaymayı düzeltir. Aradan sahne çıkarılmışsa bölümleri ayrı ayrı kontrol edin. Araç konuşmayı kendiliğinden algılamaz. Referans zamanlarını siz belirlersiniz.
- Negatif zaman, sıfır uzunluklu satır ve 100 saat veya üzeri çıktıda indirme durur. Video süresini aşan satırlar uyarıyla korunur. Üst üste gelen satırların metinleri birlikte gösterilir.
- Video desteği tarayıcının çözebildiği biçimlere bağlıdır. Zaman seçimi milisaniye cinsindendir. Kare hassasiyeti videoya ve tarayıcıya bağlıdır.
- Otomatik kayıt yoktur. Sekmeyi kapatmadan önce çıktıyı indirin. Örnek sahne çizimdir. İkinci görseldeki kısa sessiz MP4 test sırasında üretilir.

## Test

Node.js 22 veya üzeri ile depo dizininde çalıştırın.

```sh
node --test tests/timing.test.cjs
npm install --no-save --package-lock=false playwright@1.66.1
npx playwright install chromium
node tests/browser.cjs
```

Tarayıcı testi dosyayı indirip tekrar açar, WebVTT çıktısını tarayıcının kendi altyazı okuyucusuyla denetler. Ayrıca bozuk veri, hatalı zaman, arama, metin düzenleme, sayfalama, ağ istekleri ve on ekran genişliğini kontrol eder.

İsteğe bağlı MP4 testi için `libx264` destekli FFmpeg ve Chrome kurulu olmalı. PowerShell ile aşağıdaki komutları kullanabilirsiniz.

```powershell
$env:CHROME = "1"
$env:CLIP = "1"
node tests/browser.cjs
```

`TEST_URL` ile yayımlanmış sürümü, `CAPTURE` ile ekran görüntülerinin yazılacağı mevcut dizini seçebilirsiniz.

## Kaynaklar

- [W3C WAI · Captions/Subtitles](https://www.w3.org/WAI/media/av/captions/) altyazıların erişilebilirlik işlevini ve konuşma dışı sesleri ele alıyor.
- [Subtitle Edit · Visual Sync](https://niksedk.github.io/subtitleedit-avalonia/features/visual-sync.html) iki referansla doğrusal eşitlemenin kullanımını anlatıyor.
- [W3C · WebVTT](https://www.w3.org/TR/webvtt1/) web altyazısı zaman ve metin biçiminin kaynağıdır.
- [Manrope](https://github.com/googlefonts/manrope) yazı tipinin [Fontsource](https://fontsource.org/fonts/manrope) üzerinden edinilen iki yerel alt kümesi ve [SIL Open Font License](font/LICENSE) depodadır.
