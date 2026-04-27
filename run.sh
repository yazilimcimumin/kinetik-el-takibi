#!/bin/bash

echo "🎨 Kinetik El Takip Sistemi - Docker Launcher"
echo "=============================================="

# X11 erişim izni ver
xhost +local:docker > /dev/null 2>&1

# Docker kurulu mu kontrol et
if ! command -v docker &> /dev/null; then
    echo "❌ Docker kurulu değil!"
    echo "Kurulum: sudo apt install docker.io docker-compose"
    exit 1
fi

# Docker Compose kurulu mu kontrol et
if ! command -v docker-compose &> /dev/null; then
    echo "❌ Docker Compose kurulu değil!"
    echo "Kurulum: sudo apt install docker-compose"
    exit 1
fi

# Kamera var mı kontrol et
if [ ! -e /dev/video0 ]; then
    echo "⚠️  Uyarı: /dev/video0 bulunamadı. Kamera bağlı mı?"
    read -p "Devam etmek istiyor musunuz? (y/n) " -n 1 -r
    echo
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        exit 1
    fi
fi

echo "🔨 Docker image oluşturuluyor..."
docker-compose build

echo "🚀 Uygulama başlatılıyor..."
docker-compose up

# Temizlik
xhost -local:docker > /dev/null 2>&1
