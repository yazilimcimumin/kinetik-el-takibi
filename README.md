# 🎨 Kinetik El İskelet Takibi ve Kontrol Sistemi

Profesyonel, gerçek zamanlı, düşük gecikmeli el takip ve kinetik çizim sistemi. MediaPipe ile 21 nokta 3D el takibi.

## ✨ Özellikler

- **Gerçek Zamanlı Takip**: MediaPipe ile 30-60 FPS
- **Çift El Desteği**: İki el ile aynı anda çizim
- **Async Kamera**: Thread-based yakalama, sıfır gecikme
- **Derinlik Duyarlı Çizim**: Eli yaklaştır/uzaklaştır, çizgi kalınlığı değişir
- **Smoothing Filtresi**: Titremesiz, akıcı çizim
- **Neon Efekt**: Parlayan el iskeleti görselleştirmesi
- **Tam Ekran Mod**: Profesyonel sunum modu
- **FPS Göstergesi**: Performans izleme

## 🐳 Kurulum (Docker - Önerilen)

MediaPipe uyumluluk sorunları nedeniyle Docker kullanıyoruz.

```bash
# Docker kur (eğer yoksa)
sudo apt install docker.io docker-compose

# Uygulamayı çalıştır
./run.sh
```

Detaylı kurulum için: [DOCKER_SETUP.md](DOCKER_SETUP.md)

## 🏗️ Mimari

```
core/
  ├── camera.py         → Async kamera yakalama
  ├── hand_tracker.py   → MediaPipe wrapper
  ├── canvas.py         → Kinetik çizim canvas
  └── renderer.py       → Görselleştirme

logic/
  └── gesture_detector.py → Pinch jesti algılama

config.py → Konfigürasyon
main.py   → Ana uygulama
```

## ⌨️ Kontroller

- **PINCH (İşaret + Başparmak)**: Çizim modu
- **C**: Tuvali temizle
- **F**: Tam ekran aç/kapat
- **I**: Talimatları göster/gizle
- **H**: FPS göstergesini göster/gizle
- **Q**: Çıkış

## 🎯 Jestler

- **Pinch**: İşaret parmağı + başparmak → Çizim
- **Derinlik**: El mesafesi → Çizgi kalınlığı
- **İki El**: Her el farklı renk (Altın / Mor)

## 🔧 Özelleştirme

`config.py` dosyasından tüm parametreleri ayarlayabilirsiniz:

```python
# Kamera
CAMERA_WIDTH = 1920
CAMERA_HEIGHT = 1080

# MediaPipe
MAX_HANDS = 2
MIN_HAND_DETECTION_CONFIDENCE = 0.7

# Çizim
DRAW_COLOR = (255, 215, 0)  # Altın
LINE_THICKNESS_MIN = 3
LINE_THICKNESS_MAX = 12
```

## 📊 Performans

- **30-40 FPS** @ 1280x720 (Docker)
- **Gecikme**: <30ms
- **CPU**: Orta kullanım
- **RAM**: ~500MB

## �️ Teknik Detaylar

- **MediaPipe 0.8.11**: Stabil, çalışan versiyon
- **Docker**: İzole ortam, uyumluluk garantisi
- **Observer Pattern**: Modüler mimari
- **Thread-based Async I/O**: Sıfır gecikme
- **Smoothing**: Moving average filtresi
- **Alpha Blending**: Pürüzsüz görsel

## � Sorun Giderme

### Kamera Çalışmıyor
```bash
ls -l /dev/video*
sudo chmod 666 /dev/video0
```

### Docker İzin Hatası
```bash
sudo usermod -aG docker $USER
newgrp docker
```

### Display Hatası
```bash
xhost +local:docker
echo $DISPLAY
```

Detaylı sorun giderme: [DOCKER_SETUP.md](DOCKER_SETUP.md)

## 📝 Lisans

MIT - Açık kaynak, özgürce kullanılabilir

## 🙏 Teşekkürler

- [MediaPipe](https://google.github.io/mediapipe/) - Google ML framework
- [OpenCV](https://opencv.org/) - Bilgisayarlı görü
- [Docker](https://www.docker.com/) - Container platform

---

**Not**: İlk çalıştırmada Docker image oluşturulacak (~2-3 dakika). Sonraki çalıştırmalar hızlı olacak.

## 🚀 Hızlı Başlangıç

```bash
# 1. Depoyu klonla
git clone <repo-url>
cd VisualHands

# 2. Çalıştır
./run.sh

# 3. Elini kameraya tut ve pinch yap!
```
