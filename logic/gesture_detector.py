"""Jest Algılama ve Smoothing"""
import numpy as np
from collections import deque
from typing import Dict, Tuple, Optional

class GestureDetector:
    """Pinch jesti algılama ve pozisyon smoothing"""
    
    def __init__(self, pinch_threshold: float, smoothing_window: int):
        self.pinch_threshold = pinch_threshold
        self.smoothing_window = smoothing_window
        
        # Her el için ayrı geçmiş
        self.position_history: Dict[int, deque] = {}
        self.is_pinching: Dict[int, bool] = {}
        
    def process_hand(self, hand_id: int, landmarks) -> Tuple[bool, Optional[Tuple[float, float]], float]:
        """
        Bir eli işle
        Returns: (is_pinching, position, depth)
        """
        # İşaret parmağı ucu (8) ve başparmak ucu (4)
        index_tip = landmarks.landmark[8]
        thumb_tip = landmarks.landmark[4]
        
        # Mesafe hesapla (normalize edilmiş koordinatlarda)
        distance = np.sqrt(
            (index_tip.x - thumb_tip.x)**2 + 
            (index_tip.y - thumb_tip.y)**2
        )
        
        # Pinch kontrolü
        is_pinching = distance < self.pinch_threshold
        
        # Pozisyon smoothing
        if hand_id not in self.position_history:
            self.position_history[hand_id] = deque(maxlen=self.smoothing_window)
            
        self.position_history[hand_id].append((index_tip.x, index_tip.y))
        
        # Smoothed pozisyon
        if len(self.position_history[hand_id]) > 0:
            positions = np.array(self.position_history[hand_id])
            smoothed = np.mean(positions, axis=0)
            smoothed_pos = (float(smoothed[0]), float(smoothed[1]))
        else:
            smoothed_pos = (index_tip.x, index_tip.y)
            
        # Derinlik
        depth = index_tip.z
        
        self.is_pinching[hand_id] = is_pinching
        
        return is_pinching, smoothed_pos, depth
        
    def clear_hand(self, hand_id: int):
        """Bir elin geçmişini temizle"""
        if hand_id in self.position_history:
            del self.position_history[hand_id]
        if hand_id in self.is_pinching:
            del self.is_pinching[hand_id]
