import torch
from pathlib import Path
import logging
from typing import Optional, Any

logger = logging.getLogger(__name__)

class ModelLoader:
    """Utility class for loading models efficiently"""
    
    def __init__(self, models_dir: str = "models"):
        self.models_dir = Path(models_dir)
        self.loaded_models = {}
    
    def load_mistral_model(self, quantized: bool = True) -> Optional[Any]:
        """Load Mistral 7B model"""
        model_path = self.models_dir / "mistral" / "mistral-7b-instruct-v0.3-q4_k_m.gguf"
        
        if not model_path.exists():
            logger.warning(f"Mistral model not found at {model_path}")
            return None
        
        try:
            from llama_cpp import Llama
            model = Llama(
                model_path=str(model_path),
                n_ctx=4096,
                n_threads=4,
                n_gpu_layers=35 if torch.cuda.is_available() else 0,
                verbose=False
            )
            logger.info("Mistral model loaded successfully")
            return model
        except Exception as e:
            logger.error(f"Failed to load Mistral: {e}")
            return None
    
    def load_phi2_model(self) -> Optional[Any]:
        """Load Phi-2 model for autocomplete"""
        model_path = self.models_dir / "phi2" / "phi-2.Q4_K_M.gguf"
        
        if not model_path.exists():
            logger.warning(f"Phi-2 model not found at {model_path}")
            return None
        
        try:
            from llama_cpp import Llama
            model = Llama(
                model_path=str(model_path),
                n_ctx=2048,
                n_threads=4,
                n_gpu_layers=20 if torch.cuda.is_available() else 0,
                verbose=False
            )
            logger.info("Phi-2 model loaded successfully")
            return model
        except Exception as e:
            logger.error(f"Failed to load Phi-2: {e}")
            return None
    
    def load_flant5_model(self) -> Optional[Any]:
        """Load FLAN-T5-base model for grammar"""
        model_path = self.models_dir / "flan-t5"
        
        if not model_path.exists():
            logger.warning(f"FLAN-T5 model not found at {model_path}")
            return None
        
        try:
            from transformers import T5ForConditionalGeneration, T5Tokenizer
            model = T5ForConditionalGeneration.from_pretrained(str(model_path))
            tokenizer = T5Tokenizer.from_pretrained(str(model_path))
            logger.info("FLAN-T5 model loaded successfully")
            return {'model': model, 'tokenizer': tokenizer}
        except Exception as e:
            logger.error(f"Failed to load FLAN-T5: {e}")
            return None
    
    def get_model_info(self) -> dict:
        """Get information about available models"""
        models = {
            'mistral': (self.models_dir / "mistral" / "mistral-7b-instruct-v0.3-q4_k_m.gguf").exists(),
            'phi2': (self.models_dir / "phi2" / "phi-2.Q4_K_M.gguf").exists(),
            'flant5': (self.models_dir / "flan-t5" / "model.safetensors").exists()
        }
        return models