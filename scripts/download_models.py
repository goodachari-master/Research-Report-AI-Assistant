#!/usr/bin/env python3
"""
Model Download Script for Research Report AI
Run: python scripts/download_models.py
"""

import os
import sys
import subprocess
from pathlib import Path
import json

# Add project root to path
sys.path.append(str(Path(__file__).parent.parent))

MODELS_DIR = Path(__file__).parent.parent / "models"
MODELS_DIR.mkdir(exist_ok=True)

# Model configurations
MODELS = {
    "mistral": {
        "name": "Mistral-7B-Instruct-v0.3",
        "repo": "jfer1015/Mistral-7B-Instruct-v0.3-Q4_K_M-GGUF",
        "file": "mistral-7b-instruct-v0.3-q4_k_m.gguf",
        "size_gb": 4.14,
        "url": "https://huggingface.co/jfer1015/Mistral-7B-Instruct-v0.3-Q4_K_M-GGUF/resolve/main/mistral-7b-instruct-v0.3-q4_k_m.gguf"
    },
    "phi2": {
        "name": "Phi-2",
        "repo": "codegood/phi-2-Q4_K_M-GGUF",
        "file": "phi-2.Q4_K_M.gguf",
        "size_gb": 2.5,
        "url": "https://huggingface.co/codegood/phi-2-Q4_K_M-GGUF/resolve/main/phi-2.Q4_K_M.gguf"
    },
    "flant5": {
        "name": "FLAN-T5-base",
        "repo": "google/flan-t5-base",
        "size_gb": 1.0,
        "files": [
            "model.safetensors",
            "config.json",
            "tokenizer.json",
            "spiece.model",
            "special_tokens_map.json"
        ]
    }
}

def download_file(url: str, destination: Path) -> bool:
    """Download a file with progress"""
    try:
        subprocess.run([
            "wget", "-O", str(destination), url, "--progress=bar:force"
        ], check=True)
        return True
    except subprocess.CalledProcessError:
        try:
            subprocess.run([
                "curl", "-L", "-o", str(destination), url
            ], check=True)
            return True
        except:
            return False

def download_mistral():
    """Download Mistral 7B model"""
    print("\n" + "="*60)
    print(f"Downloading {MODELS['mistral']['name']}")
    print("="*60)
    
    model_dir = MODELS_DIR / "mistral"
    model_dir.mkdir(exist_ok=True)
    model_path = model_dir / MODELS["mistral"]["file"]
    
    if model_path.exists():
        print(f"✓ Model already exists: {model_path}")
        return True
    
    print(f"Size: ~{MODELS['mistral']['size_gb']} GB")
    print(f"Downloading from: {MODELS['mistral']['url']}")
    
    if download_file(MODELS["mistral"]["url"], model_path):
        print(f"✓ Downloaded to {model_path}")
        return True
    else:
        print("✗ Download failed. Please download manually from Hugging Face")
        print(f"  Repo: {MODELS['mistral']['repo']}")
        return False

def download_phi2():
    """Download Phi-2 model"""
    print("\n" + "="*60)
    print(f"Downloading {MODELS['phi2']['name']}")
    print("="*60)
    
    model_dir = MODELS_DIR / "phi2"
    model_dir.mkdir(exist_ok=True)
    model_path = model_dir / MODELS["phi2"]["file"]
    
    if model_path.exists():
        print(f"✓ Model already exists: {model_path}")
        return True
    
    print(f"Size: ~{MODELS['phi2']['size_gb']} GB")
    print(f"Downloading from: {MODELS['phi2']['url']}")
    
    if download_file(MODELS["phi2"]["url"], model_path):
        print(f"✓ Downloaded to {model_path}")
        return True
    else:
        print("✗ Download failed. Please download manually from Hugging Face")
        print(f"  Repo: {MODELS['phi2']['repo']}")
        return False

def download_flant5():
    """Download FLAN-T5-base model files"""
    print("\n" + "="*60)
    print(f"Downloading {MODELS['flant5']['name']}")
    print("="*60)
    
    model_dir = MODELS_DIR / "flan-t5"
    model_dir.mkdir(exist_ok=True)
    
    # Check if already downloaded
    all_exist = all((model_dir / f).exists() for f in MODELS["flant5"]["files"])
    if all_exist:
        print(f"✓ Model already exists: {model_dir}")
        return True
    
    print(f"Size: ~{MODELS['flant5']['size_gb']} GB")
    print(f"Downloading from Hugging Face: {MODELS['flant5']['repo']}")
    
    try:
        from huggingface_hub import snapshot_download
        snapshot_download(
            repo_id=MODELS["flant5"]["repo"],
            local_dir=str(model_dir),
            local_dir_use_symlinks=False,
            allow_patterns=MODELS["flant5"]["files"]
        )
        print(f"✓ Downloaded to {model_dir}")
        return True
    except ImportError:
        print("huggingface_hub not installed. Installing...")
        subprocess.run([sys.executable, "-m", "pip", "install", "huggingface-hub"], check=True)
        return download_flant5()
    except Exception as e:
        print(f"✗ Download failed: {e}")
        print(f"Please manually download from: https://huggingface.co/{MODELS['flant5']['repo']}")
        print(f"Required files: {', '.join(MODELS['flant5']['files'])}")
        return False

def verify_models():
    """Verify all models are correctly downloaded"""
    print("\n" + "="*60)
    print("Verifying Model Downloads")
    print("="*60)
    
    results = {}
    
    # Check Mistral
    mistral_path = MODELS_DIR / "mistral" / MODELS["mistral"]["file"]
    results["Mistral 7B"] = mistral_path.exists() and mistral_path.stat().st_size > 4e9
    
    # Check Phi-2
    phi2_path = MODELS_DIR / "phi2" / MODELS["phi2"]["file"]
    results["Phi-2"] = phi2_path.exists() and phi2_path.stat().st_size > 1.5e9
    
    # Check FLAN-T5
    flant5_dir = MODELS_DIR / "flan-t5"
    results["FLAN-T5-base"] = all((flant5_dir / f).exists() for f in MODELS["flant5"]["files"])
    
    print("\nModel Status:")
    for model, status in results.items():
        icon = "✓" if status else "✗"
        print(f"  {icon} {model}")
    
    all_ok = all(results.values())
    if all_ok:
        print("\n✅ All models downloaded successfully!")
    else:
        print("\n⚠️ Some models are missing. Please check the errors above.")
    
    return all_ok

def main():
    print("="*60)
    print("Research Report AI - Model Downloader")
    print("="*60)
    print("\nThis script will download the following models:")
    for key, model in MODELS.items():
        print(f"  - {model['name']} (~{model['size_gb']} GB)")
    
    print("\nTotal space required: ~7.5 GB")
    response = input("\nContinue? (y/n): ")
    
    if response.lower() != 'y':
        print("Download cancelled.")
        return
    
    # Download models
    success = True
    success &= download_mistral()
    success &= download_phi2()
    success &= download_flant5()
    
    # Verify downloads
    if success:
        verify_models()
    
    print("\n" + "="*60)
    print("Setup Instructions:")
    print("="*60)
    print("1. Models are saved in the 'models' directory")
    print("2. Start the backend: cd backend && python main.py")
    print("3. Open browser to: http://localhost:8000")
    print("4. Start writing your research report!")

if __name__ == "__main__":
    main()