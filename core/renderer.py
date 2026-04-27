"""Görselleştirme ve Rendering"""
import cv2
import numpy as np
from typing import Tuple

class Renderer:
    """Frame + Canvas + Skeleton birleştirme"""
    
    # MediaPipe hand connections
    HAND_CONNECTIONS = [
        (0, 1), (1, 2), (2, 3), (3, 4),  # Başparmak
        (0, 5), (5, 6), (6, 7), (7, 8),  # İşaret
        (0, 9), (9, 10), (10, 11), (11, 12),  # Orta
        (0, 13), (13, 14), (14, 15), (15, 16),  # Yüzük
        (0, 17), (17, 18), (18, 19), (19, 20),  # Serçe
        (5, 9), (9, 13), (13, 17)  # Avuç içi
    ]
    
    def __init__(self, skeleton_color: Tuple[int, int, int], 
                 glow_color: Tuple[int, int, int],
                 thickness: int, circle_radius: int):
        self.skeleton_color = skeleton_color
        self.glow_color = glow_color
        self.thickness = thickness
        self.circle_radius = circle_radius
        
    def render(self, frame: np.ndarray, canvas: np.ndarray, 
               hand_results, blend_alpha: float) -> np.ndarray:
        """Tüm katmanları birleştir"""
        output = frame.copy()
        
        # Canvas'ı blend et
        mask = cv2.cvtColor(canvas, cv2.COLOR_BGR2GRAY)
        _, mask = cv2.threshold(mask, 1, 255, cv2.THRESH_BINARY)
        
        # Canvas'ı alpha blending ile ekle
        canvas_colored = canvas.copy()
        output = cv2.addWeighted(output, 1 - blend_alpha, canvas_colored, blend_alpha, 0)
        
        # El iskeletlerini çiz
        if hand_results and hand_results.multi_hand_landmarks:
            h, w = frame.shape[:2]
            for hand_landmarks in hand_results.multi_hand_landmarks:
                self._draw_hand_skeleton(output, hand_landmarks.landmark, w, h)
                
        return output
        
    def _draw_hand_skeleton(self, image: np.ndarray, landmarks, width: int, height: int):
        """Neon efektli el iskeleti"""
        # Landmark'ları piksel koordinatlarına çevir
        points = [(int(lm.x * width), int(lm.y * height)) for lm in landmarks]
        
        # Glow efekti (kalın, parlak)
        for connection in self.HAND_CONNECTIONS:
            start_idx, end_idx = connection
            cv2.line(image, points[start_idx], points[end_idx], 
                    self.glow_color, self.thickness + 2, cv2.LINE_AA)
        
        for point in points:
            cv2.circle(image, point, self.circle_radius + 2, self.glow_color, -1, cv2.LINE_AA)
        
        # Ana çizgi (ince, koyu)
        for connection in self.HAND_CONNECTIONS:
            start_idx, end_idx = connection
            cv2.line(image, points[start_idx], points[end_idx], 
                    self.skeleton_color, self.thickness, cv2.LINE_AA)
        
        for point in points:
            cv2.circle(image, point, self.circle_radius, self.skeleton_color, -1, cv2.LINE_AA)
            
    def draw_ui(self, image: np.ndarray, fps: float, show_fps: bool, 
                show_instructions: bool):
        """UI elementlerini çiz"""
        h, w = image.shape[:2]
        
        if show_fps:
            fps_text = f"FPS: {fps:.1f}"
            cv2.putText(image, fps_text, (20, 40), 
                       cv2.FONT_HERSHEY_SIMPLEX, 1.0, (0, 255, 0), 2, cv2.LINE_AA)
        
        if show_instructions:
            instructions = [
                "PINCH (Tutma): Ciz",
                "C: Temizle",
                "F: Tam Ekran",
                "Q: Cikis"
            ]
            y_offset = h - 120
            for i, text in enumerate(instructions):
                cv2.putText(image, text, (20, y_offset + i * 30), 
                           cv2.FONT_HERSHEY_SIMPLEX, 0.6, (255, 255, 255), 1, cv2.LINE_AA)
