# EDUCOM

[English](README.md) · **Türkçe**

Okul içi iletişim ve öğrenme uygulaması (TÜBİTAK 4006 prototipi). ATICOM mesajlaşma altyapısı üzerine kurulmuştur. Tarayıcıda çalışır, telefona uygulama gibi kurulur. Sunucu yalnızca Node.js (22.13 veya üstü) ister, başka bağımlılığı yoktur.

## Özellikler

- **Sınıf grupları:** Her sınıfın bir grubu vardır. Gruba yalnızca o sınıfın öğretmenleri yazar, öğrenciler okur. Öğretmen mesajının altında kaç kişinin gördüğünü ("24/31 gördü") görür; dokununca kimin henüz görmediği listelenir. Sınıfa sonradan katılan (yeni kayıt ya da yıl sonunda sınıf atlayan) grubun yalnızca son 30 günlük mesajlarını görür; geçen yılın yazışmaları yeni gelenlere açılmaz.
- **Ödev takibi:** Öğretmen kendi sınıfına ödev ya da yazılı tarihi girer. Sınıftaki öğrenciler bunları kalan gün sayısıyla görür. Ödev girilince sınıfa telefon bildirimi gider; istenirse ödev sınıf grubunda da duyurulur.
  - **Ödev olarak ünite testi:** Öğretmen ödeve Tekrar'daki bir ünite testini bağlayabilir. Öğrenci testi ödev kartından çözer ve puanını kartta görür. Öğretmen kartta kaç öğrencinin çözdüğünü, sınıf ortalamasını ve öğrenci öğrenci puanları görür. Ödev verildikten sonraki ilk deneme sayılır; açıklamaları görüp yeniden çözmek öğretmenin gördüğünü değiştirmez. Bu deneme ilk cevaptan başlayarak kaydedilir: yarıda bırakılırsa cevaplanmayan sorular yanlış sayılır.
  - **Yazılı tarihleri:** Yazılı kartında öğrenciyi o dersin ünitelerine götüren "Çalış" düğmesi vardır.
  - **Kendime ekle:** Öğrenci kendine ödev ya da yazılı ekleyebilir; bunu yalnızca kendisi görür.
  - **Akşam hatırlatması:** Teslimden önceki akşam (18:00 civarı) yarın teslim olan ödevi ya da yazılısı olan öğrencilere telefon bildirimi gider.
  - "Yaptım" işareti bilerek yoktur: öğrencinin kendi beyanına dayanırdı.
- **Ders tekrarı:** Öğrenci kendi sınıf seviyesinde önce dersi, sonra üniteyi seçer ve o ünitenin sorularını çözer; her cevaptan sonra açıklamayı görür. Sorular da şıklar da her testte karışık sırayla gelir. Üniteler MEB'in 2026-2027 çerçeve yıllık planlarındaki sırayla gelir (9-11. sınıf Türkiye Yüzyılı Maarif Modeli, 12. sınıf mevcut program). 9. sınıfta 38 ünitenin her birinde en az 20 soru (toplam 763), 10. sınıfta her derste en az 140 soru (toplam 1120), 11 ve 12. sınıflarda her derste en az 70 soru (11. sınıfta 562, 12. sınıfta 560) vardır. Toplam 3005 soru. Öğretmenler istedikleri üniteye çoktan seçmeli ya da açık uçlu soru ekleyebilir. Öğrenci her ünitede son denemesinin sonucunu görür; öğretmen kendi sınıflarının ünite bazında toplam başarısını görür, %50'nin altındaki üniteler kırmızıdır. Her dersin satırındaki çubukta her dilim bir ünitedir; öğrenci hangi üniteyi çözdüğünü, hangisinin zayıf olduğunu görür.
- **Konu anlatımı:** 9-12. sınıflarda her dersin her ünitesinde, ünitenin konuları sırayla anlatılır: önce konu anlatılır, ardından öğrenci o konuyla ilgili bir soru çözer, açıklamayı görür ve sonraki konuya geçer. Sonunda doğrudan ünitenin testine geçebilir. Anlatım düz yazı yığını olarak değil, ara başlıklar, madde listeleri, kalın terimler, örnek kutuları ve formül kutularıyla gösterilir. Anlatıma ve testlere maskot OLY eşlik eder; OLY, OAL logosunun göz ve kaş takılmış hâlidir: soruya davet eder, doğru cevapta sevinir, yanlışta cesaret verir, test sonunda sonucu yorumlar. Toplam 530 konu (9. sınıf 127, 10. sınıf 139, 11. sınıf 122, 12. sınıf 142). Konu anlatımındaki cevaplar puan olarak kaydedilmez.
- **Yanlışlarım:** Öğrencinin testlerde yanlış yaptığı sorular kaydedilir. Tekrar sekmesinin üstündeki "Yanlışlarım" derslere göre yanlış sayısını gösterir (Matematik 3 yanlış, Fizik 5 yanlış gibi); öğrenci derse dokunup o soruları yeniden çözer. Doğru çözülen soru listeden çıkar. Konu anlatımındaki sorular buraya girmez.
- **Gelişim notu:** Öğretmen, kendi sınıfındaki bir öğrenciye gidişatı hakkında not ve genel durum (çok iyi, iyi, orta, geliştirilmeli) gönderir. Notu yalnızca o öğrenci görür.
- **Sohbet:** Özel ve grup sohbetleri, fotoğraf, sesli mesaj (Chrome, Firefox ve iPhone'daki Safari kayıtları), belge (PDF, Word, Excel, PowerPoint; en çok 10 MB), yanıtlama, okundu bilgisi, "yazıyor…" göstergesi, telefon bildirimi (Chrome, Firefox, Edge ve Safari; iPhone'da uygulamanın ana ekrana eklenmiş olması gerekir). Öğrenciler birbirine yazamaz, yalnızca öğretmenlere yazabilir. Öğretmenin kurduğu grupta birden fazla öğrenci varsa öğrenciler sadece okur. Herkes kendi mesajını silebilir, öğretmenler öğrencilerin mesajlarını da silebilir. Son üye de çıkınca grup, fotoğraf ve sesleriyle birlikte silinir.
- **Hesap silme:** Kullanıcı hesabını Profil'den siler. Test sonuçları, yanlışları, kişisel ödevleri ve ona yazılan gelişim notları da silinir. Gönderdiği mesajlar, sohbet geçmişi bozulmasın diye adıyla kalır.
- **Görünüm:** Açık, koyu ya da sistem teması; altı renk; sohbet arka planı (okul amblemi, kareli, çizgili, noktalı ya da kendi fotoğrafın); yazı boyutu. Bu ayarlar her telefonda ayrı saklanır. Uygulama her açılışta okul amblemindeki OAL harflerinin iplik gibi çizildiği kısa bir animasyonla başlar (telefonda hareketi azalt ayarı açıksa gösterilmez).
- Türkçe ve İngilizce arayüz.

## Roller ve kayıt kodları

Kayıt kodlarını yönetici yönetim panelinden, sunucuyu çalıştıran kişi de komut satırından üretir. **Öğretmen kodları O, yönetici kodları Y harfiyle başlar.** Öğretmen koduyla kayıt olan kişi öğretmen sayılır; yönetici, yönetim panelini de açabilen bir öğretmendir; diğerleri öğrencidir. Kod, kişiyi doğrudan sınıfına ve sınıf grubuna ekler. Sınıf, ilk kodu üretildiğinde kendiliğinden açılır.

```sh
node server.js invite student 9-A 30        # 9-A için 30 öğrenci kodu
node server.js invite teacher 9-A 10-B      # 9-A ve 10-B'ye giren bir öğretmenin kodu
node server.js invite admin                 # bir yönetici kodu; sınıf isteğe bağlı (invite admin 9-A)
node server.js classes                      # sınıflar ve kişi sayıları
node server.js reset <kullanıcı>            # geçici şifre verir, açık oturumları kapatır
node server.js remove <kullanıcı>           # üyeyi çıkarır, eski mesajları kalır
node server.js backup <klasör>              # veritabanı ve dosyaların yedeği
node server.js move <kullanıcı> 10-B        # öğrenciyi başka sınıfa taşır (öğretmene birden çok sınıf verilebilir)
node server.js promote                      # yıl sonu: planı gösterir; promote --yes uygular
node server.js prune 365                    # 365 günden eski fotoğraf, sesli mesaj ve belgeleri siler
node server.js remind                       # yarın teslim olan ödevlerin hatırlatmasını hemen gönderir (her akşam kendiliğinden de gider)
```

Kodlar tek kullanımlıktır, 7 gün geçerlidir ve `ABCDE-FGHJK` biçiminde yazdırılır. Öğrenci kodu elle yazabilir ya da yanındaki linke dokunabilir. Kodda karışabilecek harfler (O/0, I/1, L) ve Y kullanılmaz; böylece öğrenci kodu O ya da Y ile başlamaz.

### Yönetim paneli

Yönetici üst çubukta (bilgisayarda sol menüde) bir kalkan düğmesi görür. Panel, yukarıdaki komutların yaptığını terminal olmadan yapar:

- **Kayıt kodları:** öğrenci (tek sınıf, bir seferde en çok 200 kod), öğretmen ya da başka bir yönetici için. Kodlar bir kez gösterilir, kopyalama düğmesi vardır.
- **Sınıflar:** her sınıf, öğrenci ve öğretmen sayısıyla; sınıfa dokununca o sınıftaki kişiler listelenir.
- **Kişiler:** ad, kullanıcı adı ya da sınıfa göre aranır. Kişi açılınca yönetici sınıflarını değiştirir, şifresini sıfırlar (geçici şifre gösterilir) ya da okuldan çıkarır.

İlk yönetici kodu komut satırından üretilir (`node server.js invite admin`); sonrasında yöneticiler birbirine kod üretebilir. `promote`, `prune` ve `backup` yalnızca komut satırındadır, çünkü geri alınamazlar ya da sunucunun diskine yazarlar.

## Çalıştırma

```sh
npm start        # http://localhost:3001
npm test
```

Sunucuda `BASE_URL=https://adresin` ayarla ki kodların yanındaki linkler doğru adresi göstersin. Diğer ayarlar: `PORT` (3001), `HOST` (127.0.0.1), `DATA_DIR`. Ayarları EDUCOM klasöründeki `.env` dosyasına (`BASE_URL=https://adresin` gibi satırlar) yazarsan `invite` ve `board add` komutları da doğru adresi yazar; ortam değişkeni verilmişse o geçerli olur.

## Veriler

Her şey `data/` klasöründedir: veritabanı, fotoğraflar, sesli mesajlar, belgeler ve bildirim anahtarı. Bu klasör git'e girmez; kimseyle paylaşma. Hazır soru bankası `questions/` klasöründedir: her sınıf ve ders için bir dosya (`9-matematik.json` gibi), içinde ünite adı, konuları ve sorular. Konu anlatımları aynı dosya adlarıyla `lessons/` klasöründedir, ünite adına göre. Anlatım metni düz yazıdır; biçimi yazım belirler: boş satır paragrafı ayırır, `:` ile biten satırın altındaki satırlar liste olur, `Terim: açıklama` satırında terim kalın yazılır, `Örnek:` ile başlayan paragraf kutuya alınır. Üniteler ve konular MEB'in tymm.meb.gov.tr adresinde yayımladığı 2026-2027 taslak çerçeve yıllık planlarından (Anadolu Lisesi) alınmıştır.

## Raspberry Pi'de çalıştırma

EDUCOM 3001 portunu kullanır, bu yüzden aynı Pi'deki başka servislerle karışmaz. Aşağıdaki adımlarda kullanıcı `pi`, klasör `/home/pi/EDUCOM`; seninkiler farklıysa değiştir.

1. Projeyi Pi'ye kopyala (aşağıdaki "Güncelleme" komutuyla).

2. Tailscale ile 8443 portunda bir HTTPS adresi aç:

   ```sh
   sudo tailscale funnel --bg --https=8443 3001
   ```

   Adres `https://<pi>.<tailnet>.ts.net:8443` olur.

3. `/etc/systemd/system/educom.service` dosyasını oluştur:

   ```ini
   [Unit]
   Description=EDUCOM
   After=network-online.target
   Wants=network-online.target

   [Service]
   User=pi
   WorkingDirectory=/home/pi/EDUCOM
   Environment=PORT=3001
   Environment=BASE_URL=https://SENIN-PI.ts.net:8443
   ExecStart=/usr/bin/node server.js
   Restart=always
   NoNewPrivileges=true

   [Install]
   WantedBy=multi-user.target
   ```

   ```sh
   sudo systemctl daemon-reload
   sudo systemctl enable --now educom
   ```

4. Kodları üret:

   ```sh
   cd /home/pi/EDUCOM && BASE_URL=https://SENIN-PI.ts.net:8443 node server.js invite teacher 9-A
   ```

## Güncelleme

Önce bilgisayarında `npm test` çalıştır. Sonra kodu Pi'ye gönder ve servisi yeniden başlat. `data/` gönderilmez, yani mesajlar ve hesaplar yerinde kalır.

```sh
tar --exclude=data --exclude=.git -czf - -C ~/Desktop EDUCOM | ssh pi@PI-ADRESI 'tar -xzf -' && ssh -t pi@PI-ADRESI 'sudo systemctl restart educom'
```

Telefonlar yeni sürümü uygulama kapatılıp açılınca alır.
