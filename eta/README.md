# EDUCOM ETA

Öğrenciler USB yerine telefondan akıllı tahtaya dosya gönderir.

Tahtadaki EDUCOM ETA penceresi 6 haneli bir kod gösterir. Öğrenci telefonundaki EDUCOM'da üst çubuktaki tahta simgesine (**Tahtaya gönder**) dokunur, kodu yazar ve dosyasını seçer. Dosya birkaç saniye içinde tahtada `Masaüstü/EDUCOM ETA/<Ad Soyad (kullanıcı adı)>/` klasörüne iner. Kendiliğinden açılmaz.

- Kod 10 dakikada bir değişir; o süre içinde sınıftaki herkes aynı kodla bağlanabilir. Bağlantı 40 dakika (bir ders saati) sürer.
- Gönderilebilen türler: PDF, Word, Excel, PowerPoint, JPEG, PNG, GIF ve WebP. Tür, dosya adından değil içeriğinden belirlenir. Böylece `.desktop` ya da `.sh` gibi çalıştırılabilir dosyalar tahtaya gidemez.
- Dosya başına sınır 50 MB.
- Beş yanlış kod denemesinden sonra o hesap 15 dakika bekler.
- Tahta dosyayı aldıktan sonra Pi'deki kopyası silinir. Tahta kapalıysa bekleyen dosyalar bir gün sonra silinir.

## Kurulum

1. **Sunucuda (Pi):**
   ```sh
   node server.js board add 10-B
   ```
   Bu komut, tahtada çalıştırılacak komutu ekrana yazar. O komutta tahtanın anahtarı vardır; anahtar yalnızca bu sefer gösterilir. Komuttaki adres `.env` dosyasındaki `BASE_URL`'den gelir; adres `localhost` çıkıyorsa EDUCOM klasörüne `BASE_URL=https://PI-ADRESI.ts.net:8443` satırını içeren bir `.env` dosyası koy.

2. **Tahtada (Pardus ETAP), yalnızca bir kez:** `educom_eta.py` dosyasını tahtaya kopyala, terminal aç ve 1. adımdaki komutu çalıştır:
   ```sh
   python3 educom_eta.py kur https://PI-ADRESI.ts.net:8443 ANAHTAR
   ```
   Komut sunucuya bağlanmayı dener ve şunları yapar: ayarı `~/.config/educom-eta/` içine yazar, programı `~/.local/share/educom-eta/` içine kopyalar, masaüstüne ve uygulamalar menüsüne **EDUCOM ETA** simgesini ekler ve uygulamayı hemen açar. Bundan sonra terminal kapatılabilir; kopyaladığın dosyayı da silebilirsin. Tahtaya birden fazla kullanıcıyla giriliyorsa komutu her kullanıcı için ayrı çalıştır.

Kurulumdan sonra terminale gerek kalmaz. Öğrenci masaüstündeki **EDUCOM ETA** simgesine dokunur, ekrandaki kodu telefona yazar, dosyasını gönderir ve dosya adı pencerede görününce çarpıyla kapatır. Uygulama kendiliğinden açılmaz. Kapalıyken gönderilen dosyalar sunucuda bekler (en çok bir gün) ve uygulama açılınca iner. Uygulama zaten açıkken simgeye yeniden dokunulursa ikinci bir kopya başlamaz, açık pencere öne gelir.

Ek bir şey kurmak gerekmez: program yalnızca Python'u ve Pardus'ta hazır gelen GTK 3'ü kullanır. Pencere açılamazsa terminalde çalışır (`--konsol` ile de zorlanabilir).

## Yönetim

```sh
node server.js board list          # tahtalar ve en son ne zaman bağlandıkları
node server.js board remove <id>   # tahtayı siler, anahtarı geçersiz olur
```

Bir tahtanın anahtarı başkasının eline geçerse önce `board remove` ile tahtayı sil, sonra `board add` ile yeniden ekle.

## Test

```sh
npm test                                         # sunucu (EDUCOM klasöründe)
cd eta && python3 -m unittest test_educom_eta    # tahta uygulaması
```
