# DATUM Giriş, Güvenlik ve Yaka Kartı Operasyon Rehberi

Bu klasördeki iki HTML dosyası (**[index.html](file:///c:/Users/canca/.gemini/antigravity/scratch/datum/giris-sistemi/index.html)** ve **[bilet.html](file:///c:/Users/canca/.gemini/antigravity/scratch/datum/giris-sistemi/bilet.html)**) hiçbir kurulum veya sunucu yazılımı gerektirmeden doğrudan web sitenize yüklenerek çalışır.

---

## 1. Etkinlik Öncesi Hazırlık Akışı (Adım Adım)

1. **Web Sitesine Yükleme (Önemli: HTTPS Zorunluluğu):**
   - Telefon kameralarının QR okuyabilmesi için tarayıcılar **HTTPS** zorunluluğu koyar. `index.html` ve `bilet.html` dosyalarını kendi web sitenizin bir alt klasörüne (ör. `https://siteniz.com/datum-giris/`) veya ücretsiz GitHub Pages / Cloudflare Pages üzerine yükleyin.
2. **Ön Kayıt & CSV Hazırlığı:**
   - Katılımcı formundan (Google Forms veya kendi sitenizden) şu 5 sütunu alın:
     `Ad Soyad`, `TC Kimlik No`, `E-posta`, `Kurum`, `Rol` (`Katılımcı`, `Konuşmacı`, `Sponsor`, `VIP`).
3. **İçe Aktarım, TC Doğrulama ve TÜİK Listesi:**
   - `index.html` → **Kayıt & Ayarlar** sekmesinden CSV dosyanızı yükleyin ve **Önizle & TC Doğrula** butonuna basın.
   - Sistem 11 haneli TC Kimlik algoritma kontrolünü yapar, hatalı veya mükerrer kayıtları uyarır.
   - Aynı ekrandan **"TÜİK Resmi Liste İndir (Açık TC'li CSV)"** butonuna basıp dosyayı alın ve etkinlik öncesi TÜİK güvenliğine teslim edin.
   - Ardından **"Sisteme Aktar (Maskeli Kaydet & Masa Ata)"** butonuna basın. Açık TC'ler bellekten silinir; kapıdaki cihazlarda yalnızca maskeli TC (`12*******48`) görünür.
4. **Matbaaya Numara Sıralı Yaka Kartı Gönderimi (Alfabetik Kuyruğu Bitiren Adım):**
   - **Matbaa Yaka Kartı Listesi (CSV)** çıktısını alın. Kartlar `#0001`'den `#1500`'e kadar numaralı ve `Masa 1`, `Masa 2`, `Masa 3`, `Masa 4` + `VIP Masası` olarak eşit bölünmüştür.
   - Matbaadan kartları alfabetik değil, **numara sırasıyla kutulanmış** isteyin (ör. Masa 1 kutusu `#0001–#0350`).
5. **Katılımcılara Kişiye Özel QR Bilet Gönderimi:**
   - **Mail / Bilet Linkleri Listesi (CSV)** dosyasını indirin. Her satırda o kişiye özel `bilet.html?d=...` linki bulunur.
   - Toplu mail aracınızla (Google Sheets + Apps Script / Yet Another Mail Merge / Brevo vb.) bu linki gönderin. Mailde şu 2 cümleyi mutlaka vurgulayın:
     > *"Biletinizin ekran görüntüsünü alın ve dış kapıda kimliğinizle birlikte hazır tutun. Bu QR ve yaka kartınız 2 gün boyunca geçerlidir."*

---

## 2. Fiziksel Akış ve İzdiham Önleme Düzeni (08:30–09:30)

1000–1500 kişilik iki günlük etkinlikte (günlük ~600–800 giriş) sabah 09:00 yığılmasını eritmek için:

- **Kapasite Hesabı:**
  - Eski yöntem (Excel arama + sarıya boyama + alfabetik kart arama): Kişi başı ~40–60 sn → 3 görevliyle dakikada en fazla 3–4 kişi → 600 kişi için **2,5–3 saat kuyruk**.
  - Yeni yöntem (QR okut + 1 sn kimlik eşleştir + `#KartNo` ile raftan çek): Kişi başı **4–6 sn** → 4 görevliyle dakikada **40–50 kişi** → 600 kişi **15–20 dakikada** erir.

### Dış Kapı (3–4 Görevli — Sarı Onay)
- **Şerit:** Tek uzun sıra yerine **3 veya 4 paralel şerit** açın (ayaklı tabela: *"QR + KİMLİĞİNİZİ HAZIRLAYIN"*).
- **İşlem:** Katılımcı bir elinde QR (ekran parlaklığı açık), diğer elinde TC kimliğini uzatır. Görevli QR'ı okutur, ekrandaki **Ad Soyad + Maskeli TC** ile kimliği 1 saniyede eşleştirir ve **"Kampüse Al (Sarı)"** butonuna basar.
- **Güvenlik:** Aynı QR ekran görüntüsüyle ikinci kez gelinirse cihaz **kırmızı uyarı + sesli alarm** verir.

### Bina Girişi (3–4 Görevli — Yeşil Onay & Yaka Kartı)
- **Masa Düzeni:** Masaların üstüne büyük puntolu **MASA 1 (`#0001–#0350`)**, **MASA 2 (`#0351–#0700`)**, **MASA 3**, **MASA 4** ve ayrı bir **VIP / Konuşmacı Masası** tabelası asın.
- **Akış:**
  - **1. Gün:** Görevli QR'ı okuttuğunda ekranda dev puntolarla `MASA 2 · #0247` yazar. Görevli numaralı kutudan `#0247`'yi 2 saniyede çıkarıp teslim eder ve **"Yeşil"** onayını verir (veya yoğunlukta **"Hızlı Otomatik Yeşil Onay"** anahtarını açar).
  - **2. Gün:** Üst bardan günü **`2. Gün`** yapın. Aynı QR tekrar okutulur; sistem *"✓ Kartı 1. Gün Verildi — Direkt Geçiş"* uyarısı gösterir ve 2. gün girişini `Yeşil` olarak kaydeder.

### Sarı Olup Binaya Girmeyenlerin Takibi
- Koordinatör masaüstünden **Koordinatör Paneli → Sarı Takip Radarı** sekmesini açık tutar.
- Dış kapıdan geçip `10 dk` (ayarlanabilir) geçtiği hâlde binaya girmeyen kişiler listenin en üstünde **kırmızı yanıp sönen uyarı** ile görünür.

---

## 3. 6–8 Telefon + Google Sheets Canlı Hibrit Kurulumu (Ücretsiz Firebase)

Tüm görevli telefonlarının **0,2 saniyede** aynı Sarı/Yeşil durumunu görmesi ve Google Sheets tablonuzun da **1 dakikada bir otomatik güncellenmesi** için:

1. [Firebase Console](https://console.firebase.google.com) üzerinden ücretsiz bir proje oluşturun (**Spark Plan — kredi kartı gerekmez**).
2. **Build → Realtime Database → Create Database** adımlarını izleyin (bölge: `europe-west1`).
3. **Rules** sekmesinde etkinlik saatleri boyunca okuma/yazmayı açın; etkinlik bitiminde güvenlik için `false` yapıp kapatın:
   ```json
   {
     "rules": {
       "datum_v1": {
         ".read": true,
         ".write": true
       }
     }
   }
   ```
   *(Ek koruma için `index.html` → Ayarlar sekmesinden **Görevli PIN** belirlemeniz önerilir.)*
4. Veritabanı URL'sini (`https://....firebasedatabase.app`) iki yere girin:
   - **[google-forms-tc-kontrol.gs](file:///c:/Users/canca/.gemini/antigravity/scratch/datum/giris-sistemi/google-forms-tc-kontrol.gs)** içindeki `FIREBASE_DB_URL` satırına yapıştırıp kaydedin.
   - **[index.html](file:///c:/Users/canca/.gemini/antigravity/scratch/datum/giris-sistemi/index.html)** → **Kayıt & Ayarlar** alanına girip **Bağlan & Senkronize Et** deyin.
5. **Etkinlik Öncesi & Etkinlik Günü (Apps Script'ten Tek Tık):**
   - `firebaseeAktar` çalıştırın → Google Sheets'teki tüm geçerli katılımcılar (açık TC gönderilmeden, yalnızca maskeli TC ile) Firebase'e aktarılır.
   - `canliSenkronBaslat` çalıştırın → Firebase'deki **Sarı / Yeşil** durumları ve saatleri her 1 dakikada bir toplu olarak Google Sheets'e yazılır ve Koşullu Biçimlendirme ile otomatik boyanır.
   - `index.html` üzerinden **Diğer Görevli Telefonları İçin Bağlantı QR'ı Oluştur** butonuna basın; diğer 6–7 görevli telefon kamerasıyla bu tek QR'ı okuttuğunda aynı Firebase veritabanına otomatik bağlanır.
   - Etkinlik bitince Apps Script'ten `canliSenkronDurdur` çalıştırıp zamanlayıcıyı kapatabilirsiniz.

---

## 4. Acil Durum Planları

- **Wi-Fi / İnternet Anlık Kesilirse:** Tarama yapmaya devam edin. Sistem işlemleri yerel `offlineQueue` kuyruğunda tutar ve bağlantı geldiği saniye buluta otomatik gönderir.
- **Katılımcının Telefon Şarjı Biterse veya Maili Bulamazsa:** Görevli ekranındaki **Manuel Arama** kutusuna ad-soyad veya TC'nin son 4 hanesini yazarak aynı doğrulamayı yapabilir.
- **Dış Kapıyı Atlayıp Doğrudan Binaya Gelen Olursa:** Bina girişi ekranı **kırmızı "Dış Kapı Kaydı Yok!"** uyarısı verir. Görevli fiziki kimliği kontrol edip *"İstisna"* butonuyla onaylarsa olay güvenlik günlüğüne istisna olarak işlenir.

---

## 5. T.C. Kimlik Numarası Doğrulama Kuralları (Google Forms + Otomatik Mail)

1. **Google Forms Ayarları (Formu Doldurma Anında):**
   - **T.C. Kimlik Numarası** sorusunda **⋮ → Yanıt doğrulama → Normal ifade → Eşleşir** seçip deseni girin:
     `^[1-9][0-9]{9}[02468]$` *(11 rakam, `0` ile başlamaz, son hane çift)*.
   - Form ayarlarından **Yanıtlar → Yanıt düzenlemeye izin ver** seçeneğini açın. Böylece hatalı TC giren kişiye giden otomatik mailde kendi başvurusunu tek tıkla düzeltebileceği kişisel link yer alır.
2. **Otomatik MERNİS Kontrolü & Düzeltme Maili ([google-forms-tc-kontrol.gs](file:///c:/Users/canca/.gemini/antigravity/scratch/datum/giris-sistemi/google-forms-tc-kontrol.gs)):**
   1. Google Formunuzun **Yanıtlar** sekmesinden bağlı Google Sheets tablosunu açın.
   2. Üst menüden **Uzantılar → Apps Script**'e girin ve [google-forms-tc-kontrol.gs](file:///c:/Users/canca/.gemini/antigravity/scratch/datum/giris-sistemi/google-forms-tc-kontrol.gs) dosyasının tamamını yapıştırıp kaydedin.
   3. Google Sheets sekmesini yenileyin; üst menüye **`DATUM TC Kontrol`** menüsü eklenecektir.
   4. **`DATUM TC Kontrol → 1. Otomatik Tetikleyiciyi Kur (Tek Tık)`** seçeneğine tıklayıp Gmail/Sheets iznini verin. Bundan sonra her başvuruda 10./11. hane sağlaması, sahte tekrarlı numaralar (`11111111110` vb.) ve mükerrer kayıtlar anında kontrol edilir; hatalı TC sahiplerine otomatik düzeltme maili gider, kişi TC'sini düzelttiğinde otomatik onay maili alır.
3. **Web Kayıt Sayfası ([kayit.html](file:///c:/Users/canca/.gemini/antigravity/scratch/datum/giris-sistemi/kayit.html)) ile Anlık Form Doğrulaması (Önerilen):**
   Google Forms arayüzü 10. ve 11. hane hesabını form doldurulurken engelleyemez; bunu doğrudan form ekranında yapmak için sitenize [kayit.html](file:///c:/Users/canca/.gemini/antigravity/scratch/datum/giris-sistemi/kayit.html) dosyasını koyabilirsiniz:
   1. Apps Script editöründe sağ üstten **Dağıt → Yeni dağıtım** seçin; tür olarak **Web uygulaması** seçin, *"Erişimi olanlar"* ayarını **Herkes** yapıp **Dağıt** deyin.
   2. Verilen `https://script.google.com/macros/s/.../exec` linkini kopyalayın.
   3. [kayit.html](file:///c:/Users/canca/.gemini/antigravity/scratch/datum/giris-sistemi/kayit.html) içindeki `APPS_SCRIPT_WEBAPP_URL: ''` satırına bu linki yapıştırın. Artık hatalı TC giren kullanıcı formu hiç gönderemez; geçerli başvurular ise doğrudan aynı Google Sheets tablonuza düşer.
4. **Sistem İçe Aktarımı (`index.html`):**
   CSV'yi [index.html](file:///c:/Users/canca/.gemini/antigravity/scratch/datum/giris-sistemi/index.html) → **Kayıt & Ayarlar** ekranına yüklediğinizde tüm kurallar (rakam kontrolü, 11 hane, 0 ile başlamama, son hane çift, tekrarlı/sahte desen reddi, 10. ve 11. hane algoritma kontrolü ve mükerrer TC tespiti) otomatik çalışır ve hatalı satırları ayrı CSV olarak indirmenize imkân verir.
