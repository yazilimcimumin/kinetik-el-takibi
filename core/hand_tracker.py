"""MediaPipe Hands - Stabil 0.8.x API"""
import mediapipe as mp
import cv2
import numpy as np

class HandTracker:
    """MediaPipe Hands wrapper - 0.8.x uyumlu"""
    
    def __init__(self, model_path: str, max_hands: int, 
                 min_detection_conf: float, min_presence_conf: float, 
                 min_tracking_conf: float):
        
        self.mp_hands = mp.solutions.hands
        self.hands = self.mp_hands.Hands(
            static_image_mode=False,
            max_num_hands=max_hands,
            min_detection_confidence=min_detection_conf,
            min_tracking_confidence=min_tracking_conf
        )
        
    def process(self, frame: np.ndarray):
        """Frame'i işle ve hand landmarks döndür"""
        # BGR -> RGB
        rgb_frame = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
        
        # Process
        results = self.hands.process(rgb_frame)
        
        return results
        
    def close(self):
        """Kaynakları temizle"""
        self.hands.close()
