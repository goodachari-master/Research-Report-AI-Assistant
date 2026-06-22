from transformers import AutoTokenizer
from typing import List, Union
import torch

class TokenizerWrapper:
    """Wrapper for tokenizer with additional functionality"""
    
    def __init__(self, model_name: str = "microsoft/phi-2"):
        self.tokenizer = AutoTokenizer.from_pretrained(model_name)
        if self.tokenizer.pad_token is None:
            self.tokenizer.pad_token = self.tokenizer.eos_token
    
    def encode(self, text: str, max_length: int = 512) -> torch.Tensor:
        """Encode text to token IDs"""
        encoding = self.tokenizer(
            text,
            truncation=True,
            max_length=max_length,
            return_tensors='pt'
        )
        return encoding['input_ids']
    
    def decode(self, token_ids: torch.Tensor, skip_special_tokens: bool = True) -> str:
        """Decode token IDs to text"""
        return self.tokenizer.decode(token_ids, skip_special_tokens=skip_special_tokens)
    
    def batch_encode(self, texts: List[str], max_length: int = 512, padding: bool = True) -> dict:
        """Encode a batch of texts"""
        return self.tokenizer(
            texts,
            truncation=True,
            padding='max_length' if padding else False,
            max_length=max_length,
            return_tensors='pt'
        )
    
    def get_vocab_size(self) -> int:
        """Get vocabulary size"""
        return len(self.tokenizer)
    
    def add_special_tokens(self, tokens: List[str]):
        """Add special tokens to tokenizer"""
        self.tokenizer.add_tokens(tokens)