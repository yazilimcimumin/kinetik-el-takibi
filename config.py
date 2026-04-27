"""Sistem Konfigürasyonu"""

class Config:
    # Kamera
    CAMERA_ID = 0
    CAMERA_WIDTH = 1920
    CAMERA_HEIGHT = 1080
    CAMERA_FPS = 60
    
    # MediaPipe Hand Landmarker
    MODEL_PATH = 'hand_landmarker.task'
    MAX_HANDS = 2
    MIN_HAND_DETECTION_CONFIDENCE = 0.7
    MIN_HAND_PRESENCE_CONFIDENCE = 0.7
    MIN_TRACKING_CONFIDENCE = 0.7
    
    # Çizim
    CANVAS_BG = (0, 0, 0)
    DRAW_COLOR = (255, 215, 0)  # Altın
    DRAW_COLOR_SECONDARY = (147, 112, 219)  # Mor
    LINE_THICKNESS_MIN = 3
    LINE_THICKNESS_MAX = 12
    
    # Skeleton Görselleştirme
    SKELETON_COLOR = (180, 120, 60)
    SKELETON_GLOW = (255, 215, 0)
    SKELETON_THICKNESS = 2
    SKELETON_CIRCLE_RADIUS = 4
    
    # Jest Algılama
    PINCH_THRESHOLD = 0.04  # İşaret-başparmak mesafesi
    SMOOTHING_WINDOW = 7
    
    # UI
    FULLSCREEN = False
    SHOW_FPS = True
    SHOW_INSTRUCTIONS = True
    BLEND_ALPHA = 0.7  # Canvas blend oranı
