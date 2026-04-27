"""Kinetik Çizim Canvas"""
import numpy as np
import cv2
from typing import Tuple, Optional

class KineticCanvas:
    """Sanal tuval - derinlik duyarlı çizim"""
    
    def __init__(self, width: int, height: int, bg_color: Tuple[int, int, int]):
        self.width = width
        self.height = height
        self.canvas = np.zeros((height, width, 3), dtype=np.uint8)
        self.canvas[:] = bg_color
        
        # Çizim geçmişi
        self.last_positions = {}  # hand_id -> (x, y)
        
    def draw_line(self, hand_id: int, x: int, y: int, depth: float, 
                  color: Tuple[int, int, int], thickness_range: Tuple[int, int]):
        """Çizgi çiz"""
        # Derinliğe göre kalınlık
        thickness = self._depth_to_thickness(depth, thickness_range)
        
        # Önceki pozisyon varsa çizgi çiz
        if hand_id in self.last_positions:
            prev_x, prev_y = self.last_positions[hand_id]
            cv2.line(self.canvas, (prev_x, prev_y), (x, y), color, thickness, cv2.LINE_AA)
        
        # Pozisyonu güncelle
        self.last_positions[hand_id] = (x, y)
        
    def clear_hand(self, hand_id: int):
        """Bir elin çizim geçmişini temizle"""
        if hand_id in self.last_positions:
            del self.last_positions[hand_id]
            
    def clear_all(self):
        """Tuvali tamamen temizle"""
        self.canvas[:] = (0, 0, 0)
        self.last_positions.clear()
        
    def get_canvas(self) -> np.ndarray:
        """Canvas'ı döndür"""
        return self.canvas
        
    def _depth_to_thickness(self, depth: float, thickness_range: Tuple[int, int]) -> int:
        """Derinliği çizgi kalınlığına çevir"""
        min_thick, max_thick = thickness_range
        # Depth normalize et (-0.15 ile 0.05 arası tipik)
        normalized = np.clip((depth + 0.15) / 0.2, 0, 1)
        return int(min_thick + (max_thick - min_thick) * (1 - normalized))
