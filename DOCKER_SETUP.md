# 🐳 Docker ile Kurulum ve Çalıştırma

MediaPipe uyumluluk sorunları nedeniyle Docker kullanarak izole bir ortamda çalıştırıyoruz.

## 📋 Gereksinimler

- Docker
- Docker Compose
- X11 (GUI için)
- Webcam

## 🚀 Hızlı Başlangıç

### 1. Docker Kurulumu (eğer yoksa)

```bash
# Docker kur
sudo apt update
sudo apt install docker.io docker-compose

# Docker'ı sudo olmadan kullan
sudo usermod -aG docker $USER
newgrp docker

# Docker servisini başlat
sudo systemctl start docker
sudo systemctl enable docker
```

### 2. Uygulamayı Çalıştır

```bash
# Basit yol - otomatik script
./run.sh

# Veya manuel
xhost +local:docker
docker-compose up --build
```

### 3. Kontroller

- **PINCH (İşaret + Başparmak)**: Çizim
- **C**: Temizle
- **F**: Tam ekran
- **Q**: Çıkış

## 🔧 Sorun Giderme

### Kamera Erişim Hatası

```bash
# Kamera cihazını kontrol et
ls -l /dev/video*

# İzinleri düzelt
sudo chmod 666 /dev/video0
```

### X11 Display Hatası

```bash
# X11 forwarding'i etkinleştir
xhost +local:docker

# DISPLAY değişkenini kontrol et
echo $DISPLAY
```

### Docker İzin Hatası

```bash
# Docker grubuna ekle
sudo usermod -aG docker $USER
newgrp docker
```

### Container'ı Yeniden Başlat

```bash
# Durdur ve temizle
docker-compose down

# Yeniden başlat
docker-compose up --build
```

## 📊 Performans

Docker container içinde:
- **30-40 FPS** @ 1280x720
- **Gecikme**: ~20-30ms

## 🛠️ Geliştirme

Kod değişiklikleri otomatik olarak container'a yansır (volume mount sayesinde).

```bash
# Logları izle
docker-compose logs -f

# Container'a gir
docker exec -it visualhands_app bash

# Container'ı durdur
docker-compose down
```

## 📝 Notlar

- İlk çalıştırmada Docker image oluşturulacak (~2-3 dakika)
- Sonraki çalıştırmalar hızlı olacak
- Kamera izni gerektirir
- X11 forwarding GUI için gerekli

## 🔄 Güncelleme

```bash
# Image'ı yeniden oluştur
docker-compose build --no-cache

# Çalıştır
docker-compose up
```
