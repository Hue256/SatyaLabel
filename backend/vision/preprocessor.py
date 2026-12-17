from __future__ import annotations

from typing import Optional

import cv2
import numpy as np


def decode_image(image_bytes: bytes) -> Optional[np.ndarray]:
    """Decode uploaded bytes without writing user images to disk."""
    if not image_bytes:
        return None
    buffer = np.frombuffer(image_bytes, dtype=np.uint8)
    return cv2.imdecode(buffer, cv2.IMREAD_COLOR)


def reduce_glare(image: np.ndarray) -> np.ndarray:
    """Reduce bright reflections while preserving label text and color."""
    lab = cv2.cvtColor(image, cv2.COLOR_BGR2LAB)
    lightness, a_channel, b_channel = cv2.split(lab)
    clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
    lightness = clahe.apply(lightness)
    return cv2.cvtColor(cv2.merge((lightness, a_channel, b_channel)), cv2.COLOR_LAB2BGR)


def adaptive_text_view(image: np.ndarray) -> np.ndarray:
    """Create a clean grayscale view for OCR-oriented vision prompts."""
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    denoised = cv2.GaussianBlur(gray, (3, 3), 0)
    return cv2.adaptiveThreshold(
        denoised,
        255,
        cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
        cv2.THRESH_BINARY,
        31,
        11,
    )


def deskew(image: np.ndarray) -> np.ndarray:
    """Rotate a label so its dominant text baseline is horizontal."""
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    threshold = cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU)[1]
    points = cv2.findNonZero(threshold)
    if points is None or len(points) < 10:
        return image
    angle = cv2.minAreaRect(points)[-1]
    angle = -(90 + angle) if angle < -45 else -angle
    height, width = image.shape[:2]
    matrix = cv2.getRotationMatrix2D((width / 2, height / 2), angle, 1.0)
    return cv2.warpAffine(image, matrix, (width, height), borderMode=cv2.BORDER_REPLICATE)


def preprocess_for_vision(image_bytes: bytes) -> bytes:
    """Apply safe preprocessing and return a JPEG suitable for Gemini Vision."""
    image = decode_image(image_bytes)
    if image is None:
        return image_bytes
    processed = deskew(reduce_glare(image))
    success, encoded = cv2.imencode(".jpg", processed, [cv2.IMWRITE_JPEG_QUALITY, 88])
    return encoded.tobytes() if success else image_bytes
