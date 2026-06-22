from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect, Request, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from pydantic import BaseModel
from typing import List, Dict, Optional, Any
import asyncio
from pathlib import Path
import json
import logging
from datetime import datetime
import os

# Setup logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Import models
from models import ResearchSLM, AutocompleteModel, SpellCorrector, AdaptiveLearner

# Initialize FastAPI
app = FastAPI(title="Research Report AI Assistant", version="1.0.0")

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Paths
BASE_DIR = Path(__file__).parent.parent
MODELS_DIR = BASE_DIR / "models"
DATA_DIR = BASE_DIR / "data"

# Create necessary directories
DATA_DIR.mkdir(exist_ok=True)
(DATA_DIR / "user_models").mkdir(exist_ok=True)

# Global model instances
main_model = None
autocomplete_model = None
spell_corrector = None
adaptive_learner = None

# Request/Response models
class GenerateRequest(BaseModel):
    prompt: str
    format_type: str = "academic"
    max_length: int = 2000

class AutocompleteRequest(BaseModel):
    text: str
    num_predictions: int = 5

class GrammarRequest(BaseModel):
    text: str

class CorrectionRequest(BaseModel):
    wrong_word: str
    correct_word: str
    context: str

class ContinueRequest(BaseModel):
    context: str
    max_tokens: int = 100

class FineTuneRequest(BaseModel):
    corrections: List[Dict[str, Any]]

# Model loading on startup
@app.on_event("startup")
async def load_models():
    global main_model, autocomplete_model, spell_corrector, adaptive_learner
    
    logger.info("Loading AI models...")
    
    # Load Mistral 7B for report generation
    mistral_path = MODELS_DIR / "mistral" / "mistral-7b-instruct-v0.3-q4_k_m.gguf"
    if mistral_path.exists():
        try:
            main_model = ResearchSLM(str(mistral_path))
            logger.info("✓ Loaded Mistral 7B model")
        except Exception as e:
            logger.error(f"Failed to load Mistral 7B: {e}")
            main_model = None
    else:
        logger.warning(f"Mistral model not found at {mistral_path}")
    
    # Load Phi-2 for autocomplete
    phi2_path = MODELS_DIR / "phi2" / "phi-2.Q4_K_M.gguf"
    if phi2_path.exists():
        try:
            autocomplete_model = AutocompleteModel(str(phi2_path))
            logger.info("✓ Loaded Phi-2 model")
        except Exception as e:
            logger.error(f"Failed to load Phi-2: {e}")
            autocomplete_model = None
    else:
        logger.warning(f"Phi-2 model not found at {phi2_path}")
    
    # Load FLAN-T5 for grammar
    flan_path = MODELS_DIR / "flan-t5"
    if flan_path.exists():
        try:
            spell_corrector = SpellCorrector(str(flan_path))
            # Connect Mistral for deep spell checking
            if main_model:
                spell_corrector.set_main_model(main_model)
            logger.info("✓ Loaded FLAN-T5-base model")
        except Exception as e:
            logger.error(f"Failed to load FLAN-T5: {e}")
            spell_corrector = None
    else:
        logger.warning(f"FLAN-T5 model not found at {flan_path}")
    
    # Initialize adaptive learner
    adaptive_learner = AdaptiveLearner()
    logger.info("✓ Initialized adaptive learner")
    
    logger.info("Model loading complete")

# Health check endpoint
@app.get("/api/health")
async def health_check():
    return {
        "success": True,
        "status": "running",
        "models": {
            "mistral": {"loaded": main_model is not None},
            "phi2": {"loaded": autocomplete_model is not None},
            "flant5": {"loaded": spell_corrector is not None}
        },
        "timestamp": datetime.now().isoformat()
    }

# Generate report endpoint
@app.post("/api/generate")
async def generate_report(request: GenerateRequest):
    """Generate a complete research report"""
    if not main_model:
        raise HTTPException(status_code=503, detail="Main model not loaded")
    
    try:
        report = main_model.generate_report(
            request.prompt,
            request.format_type,
            request.max_length
        )
        return {"report": report, "success": True}
    except Exception as e:
        logger.error(f"Report generation failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))

# Autocomplete endpoint
@app.post("/api/autocomplete")
async def autocomplete(request: AutocompleteRequest):
    """Get next word predictions"""
    if not autocomplete_model:
        raise HTTPException(status_code=503, detail="Autocomplete model not loaded")
    
    try:
        predictions = autocomplete_model.predict_next_words(
            request.text,
            request.num_predictions
        )
        return {"predictions": predictions, "success": True}
    except Exception as e:
        logger.error(f"Autocomplete failed: {e}")
        return {"predictions": [], "success": False, "error": str(e)}

# Continue writing endpoint
@app.post("/api/continue")
async def continue_writing(request: ContinueRequest):
    """Continue writing from context"""
    if not main_model:
        raise HTTPException(status_code=503, detail="Main model not loaded")
    
    try:
        continuation = main_model.continue_writing(
            request.context,
            request.max_tokens
        )
        return {"continuation": continuation, "success": True}
    except Exception as e:
        logger.error(f"Continue writing failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))

# Grammar check endpoint
@app.post("/api/grammar")
async def check_grammar(request: GrammarRequest):
    """Check grammar and spelling"""
    if not spell_corrector:
        raise HTTPException(status_code=503, detail="Grammar model not loaded")
    
    try:
        errors = spell_corrector.check_grammar(request.text)
        corrected = spell_corrector.correct_sentence(request.text)
        return {"errors": errors, "corrected": corrected, "success": True}
    except Exception as e:
        logger.error(f"Grammar check failed: {e}")
        return {"errors": [], "corrected": request.text, "success": False, "error": str(e)}

# Learn correction endpoint
@app.post("/api/correct")
async def learn_correction(request: CorrectionRequest):
    """Learn from user correction"""
    if spell_corrector:
        try:
            spell_corrector.learn_correction(
                request.wrong_word,
                request.correct_word,
                request.context
            )
        except Exception as e:
            logger.error(f"Learning correction failed: {e}")
    
    if adaptive_learner:
        try:
            adaptive_learner.analyze_text(request.context)
        except Exception as e:
            logger.error(f"Style analysis failed: {e}")
    
    return {"success": True, "message": "Correction learned"}

# Analyze text endpoint
@app.post("/api/analyze")
async def analyze_text(request: GrammarRequest):
    """Analyze writing style"""
    if not adaptive_learner:
        raise HTTPException(status_code=503, detail="Adaptive learner not initialized")
    
    try:
        adaptive_learner.analyze_text(request.text)
        style_predictions = adaptive_learner.predict_next_style(request.text)
        return {"style_analysis": style_predictions, "success": True}
    except Exception as e:
        logger.error(f"Style analysis failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))

# Fine-tune endpoint
@app.post("/api/fine-tune")
async def fine_tune_model(request: FineTuneRequest):
    """Fine-tune models on user corrections"""
    if spell_corrector:
        try:
            asyncio.create_task(spell_corrector.fine_tune_async(request.corrections))
            return {"success": True, "message": "Fine-tuning started"}
        except Exception as e:
            logger.error(f"Fine-tuning failed: {e}")
            raise HTTPException(status_code=500, detail=str(e))
    
    raise HTTPException(status_code=503, detail="Grammar model not available")

# Corrections count endpoint
@app.get("/api/corrections/count")
async def get_corrections_count():
    """Get number of user corrections learned"""
    count = 0
    if spell_corrector and hasattr(spell_corrector, 'user_corrections'):
        count = len(spell_corrector.user_corrections)
    return {"count": count, "success": True}

# WebSocket for real-time updates
@app.websocket("/ws/live")
async def websocket_endpoint(websocket: WebSocket):
    await websocket.accept()
    logger.info("WebSocket client connected")
    
    try:
        while True:
            data = await websocket.receive_json()
            action = data.get("action")
            text = data.get("text", "")
            
            if action == "autocomplete" and autocomplete_model:
                # Send processing status
                await websocket.send_json({
                    "type": "status",
                    "status": "processing",
                    "message": "Getting suggestions..."
                })
                
                predictions = autocomplete_model.predict_next_words(text, 5)
                
                await websocket.send_json({
                    "type": "autocomplete",
                    "predictions": predictions
                })
            
            elif action == "grammar" and spell_corrector:
                await websocket.send_json({
                    "type": "status",
                    "status": "processing",
                    "message": "Checking grammar..."
                })
                
                errors = spell_corrector.check_grammar(text)
                
                await websocket.send_json({
                    "type": "grammar",
                    "errors": errors[:5]
                })
            
            elif action == "style" and adaptive_learner:
                style = adaptive_learner.predict_next_style(text)
                await websocket.send_json({
                    "type": "style",
                    "suggestions": style
                })
    
    except WebSocketDisconnect:
        logger.info("WebSocket client disconnected")
    except Exception as e:
        logger.error(f"WebSocket error: {e}")

# Serve frontend
@app.get("/")
async def serve_frontend():
    frontend_index = BASE_DIR / "frontend" / "index.html"
    if frontend_index.exists():
        return FileResponse(frontend_index, media_type="text/html")
    return {"message": "Frontend not found"}

# Serve static files
app.mount("/css", StaticFiles(directory=BASE_DIR / "frontend" / "css"), name="css")
app.mount("/js", StaticFiles(directory=BASE_DIR / "frontend" / "js"), name="js")
app.mount("/assets", StaticFiles(directory=BASE_DIR / "frontend" / "assets"), name="assets")

# Add import at the top
from training.model_persistence import ModelPersistence
import shutil
import zipfile
from io import BytesIO

# Initialize model persistence
model_persistence = ModelPersistence()

# New endpoints for training persistence

@app.post("/api/train/save")
async def save_trained_model(request: Request):
    """Save the current trained model state"""
    global spell_corrector, adaptive_learner
    
    try:
        success = model_persistence.save_trained_model(spell_corrector, adaptive_learner)
        
        if success:
            info = model_persistence.get_model_info()
            return {
                "success": True,
                "message": "Model saved successfully",
                "info": info
            }
        else:
            return {
                "success": False,
                "error": "Failed to save model"
            }
    except Exception as e:
        logger.error(f"Error saving model: {e}")
        return {
            "success": False,
            "error": str(e)
        }

@app.post("/api/train/load")
async def load_trained_model():
    """Load previously saved trained model"""
    global spell_corrector, adaptive_learner
    
    try:
        success = model_persistence.load_trained_model(spell_corrector, adaptive_learner)
        
        if success:
            info = model_persistence.get_model_info()
            return {
                "success": True,
                "message": "Model loaded successfully",
                "has_trained_model": True,
                "info": info
            }
        else:
            return {
                "success": True,
                "has_trained_model": False,
                "message": "No saved model found"
            }
    except Exception as e:
        logger.error(f"Error loading model: {e}")
        return {
            "success": False,
            "error": str(e)
        }

@app.get("/api/train/info")
async def get_training_info():
    """Get information about trained model"""
    try:
        info = model_persistence.get_model_info()
        return {
            "success": True,
            "info": info
        }
    except Exception as e:
        return {
            "success": False,
            "error": str(e)
        }

@app.post("/api/train/export")
async def export_trained_model():
    """Export trained model as zip file"""
    try:
        # Create zip file
        zip_buffer = BytesIO()
        with zipfile.ZipFile(zip_buffer, 'w', zipfile.ZIP_DEFLATED) as zip_file:
            # Add pickle files
            if model_persistence.corrections_file.exists():
                zip_file.write(model_persistence.corrections_file, 'user_corrections.pkl')
            if model_persistence.style_profile_file.exists():
                zip_file.write(model_persistence.style_profile_file, 'user_style.pkl')
            if model_persistence.model_state_file.exists():
                zip_file.write(model_persistence.model_state_file, 'model_state.json')
        
        zip_buffer.seek(0)
        
        # Save to temp file
        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        filename = f"trained_model_{timestamp}.zip"
        filepath = DATA_DIR / "exports" / filename
        filepath.parent.mkdir(exist_ok=True)
        
        with open(filepath, 'wb') as f:
            f.write(zip_buffer.getvalue())
        
        return {
            "success": True,
            "filename": filename,
            "filepath": str(filepath)
        }
    except Exception as e:
        logger.error(f"Error exporting model: {e}")
        return {
            "success": False,
            "error": str(e)
        }

@app.get("/api/train/download/{filename}")
async def download_exported_model(filename: str):
    """Download exported model zip file"""
    filepath = DATA_DIR / "exports" / filename
    if filepath.exists():
        return FileResponse(
            filepath,
            media_type='application/zip',
            filename=filename
        )
    raise HTTPException(status_code=404, detail="File not found")

@app.post("/api/train/import")
async def import_trained_model(file: UploadFile = File(...)):
    """Import trained model from zip file"""
    global spell_corrector, adaptive_learner
    
    try:
        # Save uploaded file
        import_path = DATA_DIR / "imports"
        import_path.mkdir(exist_ok=True)
        
        zip_path = import_path / file.filename
        with open(zip_path, 'wb') as f:
            content = await file.read()
            f.write(content)
        
        # Extract zip
        extract_path = import_path / "extracted"
        extract_path.mkdir(exist_ok=True)
        
        with zipfile.ZipFile(zip_path, 'r') as zip_ref:
            zip_ref.extractall(extract_path)
        
        # Import model
        success = model_persistence.import_model(str(extract_path))
        
        if success:
            # Reload the model
            model_persistence.load_trained_model(spell_corrector, adaptive_learner)
            info = model_persistence.get_model_info()
            
            # Cleanup
            shutil.rmtree(extract_path)
            zip_path.unlink()
            
            return {
                "success": True,
                "message": "Model imported successfully",
                "info": info
            }
        else:
            return {
                "success": False,
                "error": "Failed to import model"
            }
    except Exception as e:
        logger.error(f"Error importing model: {e}")
        return {
            "success": False,
            "error": str(e)
        }
        
if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
