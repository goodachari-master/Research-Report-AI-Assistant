import json
from pathlib import Path
from typing import List, Dict, Any
import logging
from collections import Counter

logger = logging.getLogger(__name__)

class DataProcessor:
    """Process and prepare training data"""
    
    def __init__(self, data_dir: str = "data"):
        self.data_dir = Path(data_dir)
        self.raw_dir = self.data_dir / "raw"
        self.processed_dir = self.data_dir / "processed"
        
        self.raw_dir.mkdir(parents=True, exist_ok=True)
        self.processed_dir.mkdir(parents=True, exist_ok=True)
    
    def load_academic_papers(self, file_path: str) -> List[str]:
        """Load academic papers from JSON/JSONL format"""
        texts = []
        path = Path(file_path)
        
        if path.suffix == '.jsonl':
            with open(path, 'r') as f:
                for line in f:
                    data = json.loads(line)
                    if 'abstract' in data:
                        texts.append(data['abstract'])
                    if 'body_text' in data:
                        texts.append(data['body_text'])
        elif path.suffix == '.json':
            with open(path, 'r') as f:
                data = json.load(f)
                if isinstance(data, list):
                    for item in data:
                        if 'text' in item:
                            texts.append(item['text'])
                elif isinstance(data, dict) and 'text' in data:
                    texts.append(data['text'])
        
        logger.info(f"Loaded {len(texts)} documents from {file_path}")
        return texts
    
    def load_user_corrections(self) -> List[Dict]:
        """Load user corrections for training"""
        corrections_path = self.data_dir / "user_models" / "user_corrections.json"
        if corrections_path.exists():
            with open(corrections_path, 'r') as f:
                return json.load(f)
        return []
    
    def prepare_training_data(self, corrections: List[Dict]) -> List[Dict]:
        """Prepare training pairs from corrections"""
        training_pairs = []
        
        for word, data in corrections.items():
            if data.get('count', 0) >= 2:  # Only use corrections that happened multiple times
                for example in data.get('examples', []):
                    context = example.get('context', '')
                    # Replace wrong word with correct in context
                    corrected_context = context.replace(word, data['correct'])
                    training_pairs.append({
                        'input': f"fix grammar: {context}",
                        'output': corrected_context
                    })
        
        logger.info(f"Prepared {len(training_pairs)} training pairs")
        return training_pairs
    
    def extract_vocabulary(self, texts: List[str], min_frequency: int = 3) -> List[str]:
        """Extract vocabulary from texts"""
        all_words = []
        for text in texts:
            words = text.lower().split()
            all_words.extend([w for w in words if len(w) > 2])
        
        word_counts = Counter(all_words)
        vocabulary = [word for word, count in word_counts.items() if count >= min_frequency]
        
        logger.info(f"Extracted {len(vocabulary)} unique words")
        return vocabulary
    
    def save_processed_data(self, data: Any, filename: str):
        """Save processed data to disk"""
        save_path = self.processed_dir / filename
        with open(save_path, 'w') as f:
            json.dump(data, f, indent=2)
        logger.info(f"Saved processed data to {save_path}")
    
    def load_processed_data(self, filename: str) -> Any:
        """Load processed data from disk"""
        load_path = self.processed_dir / filename
        if load_path.exists():
            with open(load_path, 'r') as f:
                return json.load(f)
        return None