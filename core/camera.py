"""Async Kamera Yakalama"""
import cv2
import threading
from queue import Queue
from typing import Optional
import numpy as np

class AsyncCamera:
    """Thread-based async kamera - sıfır gecikme"""
    
    def __init__(self, camera_id: int, width: int, height: int, fps: int):
        self.cap = cv2.VideoCapture(camera_id)
        self.cap.set(cv2.CAP_PROP_FRAME_WIDTH, width)
        self.cap.set(cv2.CAP_PROP_FRAME_HEIGHT, height)
        self.cap.set(cv2.CAP_PROP_FPS, fps)
        self.cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)
        
        self.queue = Queue(maxsize=2)
        self.stopped = False
        self.thread = None
        
    def start(self):
        """Yakalama thread'ini başlat"""
        self.thread = threading.Thread(target=self._capture_loop, daemon=True)
        self.thread.start()
        return self
        
    def _capture_loop(self):
        """Arka planda sürekli frame yakala"""
        while not self.stopped:
            ret, frame = self.cap.read()
            if ret:
                # Queue'yu temizle, sadece en güncel frame'i tut
                while not self.queue.empty():
                    try:
                        self.queue.get_nowait()
                    except:
                        pass
                        
                if not self.queue.full():
                    self.queue.put(frame)
                    
    def read(self) -> Optional[np.ndarray]:
        """En güncel frame'i al"""
        if not self.queue.empty():
            return self.queue.get()
        return None
        
    def stop(self):
        """Yakalamayı durdur"""
        self.stopped = True
        if self.thread:
            self.thread.join(timeout=1.0)
        self.cap.release()
        
    def get_actual_resolution(self):
        """Gerçek kamera çözünürlüğünü döndür"""
        width = int(self.cap.get(cv2.CAP_PROP_FRAME_WIDTH))
        height = int(self.cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
        return width, height
