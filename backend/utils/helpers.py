import re
from typing import List, Tuple
import hashlib
import json
from pathlib import Path

def clean_text(text: str) -> str:
    """Clean and normalize text"""
    # Remove extra whitespace
    text = re.sub(r'\s+', ' ', text)
    # Remove special characters but keep punctuation
    text = re.sub(r'[^\w\s\.\,\!\?\;\:\"\'\(\)\[\]\{\}]', '', text)
    return text.strip()

def split_into_sentences(text: str) -> List[str]:
    """Split text into sentences"""
    # Simple sentence splitting
    sentences = re.split(r'(?<=[.!?])\s+', text)
    return [s.strip() for s in sentences if s.strip()]

def get_text_hash(text: str) -> str:
    """Get hash of text for caching"""
    return hashlib.md5(text.encode()).hexdigest()

def truncate_text(text: str, max_length: int = 1000) -> str:
    """Truncate text to maximum length"""
    if len(text) <= max_length:
        return text
    return text[:max_length] + "..."

def extract_keywords(text: str, top_k: int = 10) -> List[str]:
    """Extract keywords from text using simple frequency"""
    words = re.findall(r'\b[a-zA-Z]{3,}\b', text.lower())
    from collections import Counter
    word_counts = Counter(words)
    return [word for word, _ in word_counts.most_common(top_k)]

def save_json(data: dict, filepath: str):
    """Save data to JSON file"""
    path = Path(filepath)
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, 'w') as f:
        json.dump(data, f, indent=2)

def load_json(filepath: str) -> dict:
    """Load data from JSON file"""
    path = Path(filepath)
    if path.exists():
        with open(path, 'r') as f:
            return json.load(f)
    return {}