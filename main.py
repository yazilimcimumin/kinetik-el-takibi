#!/usr/bin/env python3
"""
🎨 Kinetik El İskelet Takibi ve Kontrol Sistemi
Profesyonel, gerçek zamanlı, düşük gecikmeli
"""

import cv2
import time
from config import Config
from core.camera import AsyncCamera
from core.hand_tracker import HandTracker
from core.canvas import KineticCanvas
from core.renderer import Renderer
from logic.gesture_detector import GestureDetector

class VisualHandsApp:
    """Ana uygulama"""
    
    def __init__(self):
        print("🚀 Sistem başlatılıyor...")
        
        # Kamera
        self.camera = AsyncCamera(
            Config.CAMERA_ID,
            Config.CAMERA_WIDTH,
            Config.CAMERA_HEIGHT,
            Config.CAMERA_FPS
        ).start()
        
        time.sleep(0.5)  # Kamera ısınması
        
        # Gerçek çözünürlük
        actual_width, actual_height = self.camera.get_actual_resolution()
        print(f"📷 Kamera: {actual_width}x{actual_height}")
        
        # Hand Tracker
        self.tracker = HandTracker(
            Config.MODEL_PATH,
            Config.MAX_HANDS,
            Config.MIN_HAND_DETECTION_CONFIDENCE,
            Config.MIN_HAND_PRESENCE_CONFIDENCE,
            Config.MIN_TRACKING_CONFIDENCE
        )
        
        # Canvas
        self.canvas = KineticCanvas(
            actual_width,
            actual_height,
            Config.CANVAS_BG
        )
        
        # Renderer
        self.renderer = Renderer(
            Config.SKELETON_COLOR,
            Config.SKELETON_GLOW,
            Config.SKELETON_THICKNESS,
            Config.SKELETON_CIRCLE_RADIUS
        )
        
        # Gesture Detector
        self.gesture_detector = GestureDetector(
            Config.PINCH_THRESHOLD,
            Config.SMOOTHING_WINDOW
        )
        
        # State
        self.fullscreen = Config.FULLSCREEN
        self.show_fps = Config.SHOW_FPS
        self.show_instructions = Config.SHOW_INSTRUCTIONS
        self.running = True
        
        # FPS hesaplama
        self.fps = 0
        self.frame_count = 0
        self.fps_start_time = time.time()
        
        print("✅ Sistem hazır!")
        
    def run(self):
        """Ana döngü"""
        window_name = "Kinetik El Takip Sistemi"
        cv2.namedWindow(window_name, cv2.WINDOW_NORMAL)
        
        if self.fullscreen:
            cv2.setWindowProperty(window_name, cv2.WND_PROP_FULLSCREEN, cv2.WINDOW_FULLSCREEN)
        
        while self.running:
            frame = self.camera.read()
            if frame is None:
                continue
                
            # Mirror effect
            frame = cv2.flip(frame, 1)
            
            # Hand tracking
            results = self.tracker.process(frame)
            
            # Gesture detection ve çizim
            if results and results.multi_hand_landmarks:
                h, w = frame.shape[:2]
                
                for hand_id, hand_landmarks in enumerate(results.multi_hand_landmarks):
                    is_pinching, norm_pos, depth = self.gesture_detector.process_hand(
                        hand_id, hand_landmarks
                    )
                    
                    if is_pinching and norm_pos:
                        # Normalize koordinatları piksel koordinatlarına çevir
                        x = int(norm_pos[0] * w)
                        y = int(norm_pos[1] * h)
                        
                        # Renk seç (her el için farklı)
                        color = Config.DRAW_COLOR if hand_id == 0 else Config.DRAW_COLOR_SECONDARY
                        
                        # Çiz
                        self.canvas.draw_line(
                            hand_id, x, y, depth, color,
                            (Config.LINE_THICKNESS_MIN, Config.LINE_THICKNESS_MAX)
                        )
                    else:
                        # Pinch yapılmıyorsa geçmişi temizle
                        self.canvas.clear_hand(hand_id)
            
            # Render
            output = self.renderer.render(
                frame,
                self.canvas.get_canvas(),
                results,
                Config.BLEND_ALPHA
            )
            
            # FPS hesapla
            self._update_fps()
            
            # UI çiz
            self.renderer.draw_ui(
                output,
                self.fps,
                self.show_fps,
                self.show_instructions
            )
            
            # Göster
            cv2.imshow(window_name, output)
            
            # Kontroller
            key = cv2.waitKey(1) & 0xFF
            self._handle_key(key, window_name)
            
        self._cleanup()
        
    def _update_fps(self):
        """FPS hesapla"""
        self.frame_count += 1
        elapsed = time.time() - self.fps_start_time
        
        if elapsed > 1.0:
            self.fps = self.frame_count / elapsed
            self.frame_count = 0
            self.fps_start_time = time.time()
            
    def _handle_key(self, key: int, window_name: str):
        """Klavye kontrolü"""
        if key == ord('q'):
            self.running = False
        elif key == ord('c'):
            self.canvas.clear_all()
        elif key == ord('f'):
            self.fullscreen = not self.fullscreen
            if self.fullscreen:
                cv2.setWindowProperty(window_name, cv2.WND_PROP_FULLSCREEN, cv2.WINDOW_FULLSCREEN)
            else:
                cv2.setWindowProperty(window_name, cv2.WND_PROP_FULLSCREEN, cv2.WINDOW_NORMAL)
        elif key == ord('i'):
            self.show_instructions = not self.show_instructions
        elif key == ord('h'):
            self.show_fps = not self.show_fps
            
    def _cleanup(self):
        """Temizlik"""
        print("🧹 Temizlik yapılıyor...")
        self.camera.stop()
        self.tracker.close()
        cv2.destroyAllWindows()
        print("👋 Görüşürüz!")

def main():
    app = VisualHandsApp()
    app.run()

if __name__ == "__main__":
    main()
