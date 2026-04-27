# Ubuntu 20.04 base - MediaPipe 0.8.x için stabil
FROM ubuntu:20.04

# Timezone ayarı (interaktif prompt'u önlemek için)
ENV DEBIAN_FRONTEND=noninteractive
ENV TZ=Europe/Istanbul

# Sistem paketleri
RUN apt-get update && apt-get install -y \
    python3.8 \
    python3-pip \
    python3-dev \
    libgl1-mesa-glx \
    libglib2.0-0 \
    libsm6 \
    libxext6 \
    libxrender-dev \
    libgomp1 \
    libgstreamer1.0-0 \
    libgstreamer-plugins-base1.0-0 \
    wget \
    && rm -rf /var/lib/apt/lists/*

# Python paketleri - mevcut stabil versiyonlar
RUN pip3 install --no-cache-dir \
    opencv-python==4.8.0.74 \
    mediapipe==0.10.9 \
    numpy==1.24.3

# Çalışma dizini
WORKDIR /app

# Uygulama dosyalarını kopyala
COPY . /app/

# X11 forwarding için
ENV DISPLAY=:0

# Kamera erişimi için
RUN groupadd -g 1000 appuser && \
    useradd -r -u 1000 -g appuser appuser

# Çalıştır
CMD ["python3", "main.py"]
