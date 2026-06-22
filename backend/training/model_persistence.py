"""
Model Persistence Manager - Handles saving/loading trained models using pickle
"""

import pickle
import json
import torch
from pathlib import Path
from datetime import datetime
import logging
from typing import Dict, Any, Optional
import shutil

logger = logging.getLogger(__name__)

class ModelPersistence:
    """Manages saving and loading trained models with pickle"""
    
    def __init__(self, models_dir: str = "models"):
        self.models_dir = Path(models_dir)
        self.trained_models_dir = self.models_dir / "trained"
        self.trained_models_dir.mkdir(parents=True, exist_ok=True)
        
        self.model_state_file = self.trained_models_dir / "model_state.json"
        self.corrections_file = self.trained_models_dir / "user_corrections.pkl"
        self.style_profile_file = self.trained_models_dir / "user_style.pkl"
        self.backup_dir = self.trained_models_dir / "backups"
        self.backup_dir.mkdir(parents=True, exist_ok=True)
        
    def save_trained_model(self, spell_corrector, adaptive_learner, force: bool = False, create_backup: bool = True):
        """
        Save the trained model state to pickle files
        
        Args:
            spell_corrector: SpellCorrector instance with user corrections
            adaptive_learner: AdaptiveLearner instance with style profile
            force: Force save even if no changes
            create_backup: Create a backup before saving
        """
        try:
            # Create backup if requested and files exist
            if create_backup and self.corrections_file.exists():
                self._create_backup()
            
            saved_items = []
            
            # Save user corrections
            if spell_corrector and hasattr(spell_corrector, 'user_corrections'):
                corrections_data = {
                    'user_corrections': spell_corrector.user_corrections,
                    'correction_history': getattr(spell_corrector, 'correction_history', []),
                    'timestamp': datetime.now().isoformat(),
                    'version': '1.0',
                    'total_corrections': len(spell_corrector.user_corrections)
                }
                
                with open(self.corrections_file, 'wb') as f:
                    pickle.dump(corrections_data, f, protocol=pickle.HIGHEST_PROTOCOL)
                saved_items.append('corrections')
                logger.info(f"Saved {len(spell_corrector.user_corrections)} user corrections to {self.corrections_file}")
            
            # Save style profile
            if adaptive_learner and hasattr(adaptive_learner, 'user_style'):
                style_data = {
                    'user_style': adaptive_learner.user_style,
                    'timestamp': datetime.now().isoformat(),
                    'version': '1.0',
                    'vocabulary_size': len(adaptive_learner.user_style.get('vocabulary', {}))
                }
                
                with open(self.style_profile_file, 'wb') as f:
                    pickle.dump(style_data, f, protocol=pickle.HIGHEST_PROTOCOL)
                saved_items.append('style')
                logger.info(f"Saved style profile to {self.style_profile_file}")
            
            # Save metadata
            metadata = {
                'last_trained': datetime.now().isoformat(),
                'corrections_count': len(spell_corrector.user_corrections) if spell_corrector else 0,
                'style_analyses': len(adaptive_learner.user_style.get('vocabulary', {})) if adaptive_learner else 0,
                'version': '1.0',
                'saved_items': saved_items
            }
            
            with open(self.model_state_file, 'w') as f:
                json.dump(metadata, f, indent=2)
            
            logger.info(f"Model saved successfully at {datetime.now().isoformat()}")
            return True
            
        except Exception as e:
            logger.error(f"Failed to save trained model: {e}")
            return False
    
    def _create_backup(self):
        """Create a backup of current model files"""
        try:
            backup_timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
            backup_folder = self.backup_dir / f"backup_{backup_timestamp}"
            backup_folder.mkdir(parents=True, exist_ok=True)
            
            # Backup corrections file
            if self.corrections_file.exists():
                shutil.copy2(self.corrections_file, backup_folder / "user_corrections.pkl")
            
            # Backup style file
            if self.style_profile_file.exists():
                shutil.copy2(self.style_profile_file, backup_folder / "user_style.pkl")
            
            # Backup metadata
            if self.model_state_file.exists():
                shutil.copy2(self.model_state_file, backup_folder / "model_state.json")
            
            # Clean old backups (keep last 5)
            backups = sorted(self.backup_dir.glob("backup_*"))
            for old_backup in backups[:-5]:
                shutil.rmtree(old_backup)
            
            logger.info(f"Backup created at {backup_folder}")
            return True
        except Exception as e:
            logger.error(f"Failed to create backup: {e}")
            return False
    
    def load_trained_model(self, spell_corrector, adaptive_learner):
        """
        Load trained model from pickle files
        
        Returns:
            bool: True if loaded successfully, False otherwise
        """
        loaded = False
        load_details = []
        
        # Load user corrections
        if self.corrections_file.exists():
            try:
                with open(self.corrections_file, 'rb') as f:
                    data = pickle.load(f)
                    
                if spell_corrector:
                    # Handle both old and new format
                    if 'user_corrections' in data:
                        spell_corrector.user_corrections = data.get('user_corrections', {})
                    else:
                        # Old format where data is directly the corrections dict
                        spell_corrector.user_corrections = data if isinstance(data, dict) else {}
                    
                    spell_corrector.correction_history = data.get('correction_history', [])
                    
                    # Save to JSON for compatibility
                    if hasattr(spell_corrector, 'save_user_dictionary'):
                        spell_corrector.save_user_dictionary()
                
                correction_count = len(data.get('user_corrections', data if isinstance(data, dict) else {}))
                load_details.append(f"{correction_count} corrections")
                logger.info(f"Loaded {correction_count} user corrections")
                loaded = True
            except Exception as e:
                logger.error(f"Failed to load corrections: {e}")
        
        # Load style profile
        if self.style_profile_file.exists():
            try:
                with open(self.style_profile_file, 'rb') as f:
                    data = pickle.load(f)
                    
                if adaptive_learner:
                    if 'user_style' in data:
                        adaptive_learner.user_style = data.get('user_style', {})
                    else:
                        # Old format where data is directly the style dict
                        adaptive_learner.user_style = data if isinstance(data, dict) else {}
                    
                    if hasattr(adaptive_learner, 'load_profile'):
                        adaptive_learner.load_profile()
                
                vocab_size = len(data.get('user_style', data if isinstance(data, dict) else {}).get('vocabulary', {}))
                load_details.append(f"{vocab_size} style patterns")
                logger.info(f"Loaded style profile with {vocab_size} words")
                loaded = True
            except Exception as e:
                logger.error(f"Failed to load style profile: {e}")
        
        if loaded:
            logger.info(f"Model loaded successfully: {', '.join(load_details)}")
        else:
            logger.info("No saved model found")
        
        return loaded
    
    def get_model_info(self) -> Dict[str, Any]:
        """Get information about the saved trained model"""
        info = {
            'has_trained_model': False,
            'last_trained': None,
            'corrections_count': 0,
            'style_analyses': 0,
            'files': {},
            'backup_count': 0
        }
        
        # Check corrections file
        if self.corrections_file.exists():
            try:
                size_mb = self.corrections_file.stat().st_size / (1024 * 1024)
                info['files']['corrections'] = {
                    'path': str(self.corrections_file),
                    'size_bytes': self.corrections_file.stat().st_size,
                    'size_mb': round(size_mb, 2)
                }
                info['has_trained_model'] = True
            except Exception as e:
                logger.error(f"Error reading corrections file: {e}")
        
        # Check style file
        if self.style_profile_file.exists():
            try:
                size_mb = self.style_profile_file.stat().st_size / (1024 * 1024)
                info['files']['style'] = {
                    'path': str(self.style_profile_file),
                    'size_bytes': self.style_profile_file.stat().st_size,
                    'size_mb': round(size_mb, 2)
                }
            except Exception as e:
                logger.error(f"Error reading style file: {e}")
        
        # Load metadata
        if self.model_state_file.exists():
            try:
                with open(self.model_state_file, 'r') as f:
                    metadata = json.load(f)
                    info['last_trained'] = metadata.get('last_trained')
                    info['corrections_count'] = metadata.get('corrections_count', 0)
                    info['style_analyses'] = metadata.get('style_analyses', 0)
                    info['has_trained_model'] = info['corrections_count'] > 0
            except Exception as e:
                logger.error(f"Failed to load metadata: {e}")
                # Try to get counts from pickle files directly
                if self.corrections_file.exists():
                    try:
                        with open(self.corrections_file, 'rb') as f:
                            data = pickle.load(f)
                            if 'user_corrections' in data:
                                info['corrections_count'] = len(data['user_corrections'])
                            elif isinstance(data, dict):
                                info['corrections_count'] = len(data)
                            info['has_trained_model'] = info['corrections_count'] > 0
                    except:
                        pass
        
        # Count backups
        try:
            info['backup_count'] = len(list(self.backup_dir.glob("backup_*")))
        except:
            pass
        
        return info
    
    def export_model(self, export_path: str, include_backups: bool = False) -> bool:
        """
        Export trained model to a specific location
        
        Args:
            export_path: Path to export directory
            include_backups: Whether to include backups in export
        """
        export_dir = Path(export_path)
        export_dir.mkdir(parents=True, exist_ok=True)
        
        try:
            # Export main model files
            if self.corrections_file.exists():
                shutil.copy2(self.corrections_file, export_dir / "user_corrections.pkl")
            
            if self.style_profile_file.exists():
                shutil.copy2(self.style_profile_file, export_dir / "user_style.pkl")
            
            if self.model_state_file.exists():
                shutil.copy2(self.model_state_file, export_dir / "model_state.json")
            
            # Create info file
            info = self.get_model_info()
            info['exported_at'] = datetime.now().isoformat()
            with open(export_dir / "export_info.json", 'w') as f:
                json.dump(info, f, indent=2)
            
            # Export backups if requested
            if include_backups and self.backup_dir.exists():
                backups_export = export_dir / "backups"
                backups_export.mkdir(exist_ok=True)
                for backup in self.backup_dir.glob("backup_*"):
                    shutil.copytree(backup, backups_export / backup.name)
            
            logger.info(f"Model exported to {export_dir}")
            return True
        except Exception as e:
            logger.error(f"Failed to export model: {e}")
            return False
    
    def import_model(self, import_path: str, restore_from_backup: bool = False) -> bool:
        """
        Import trained model from a specific location
        
        Args:
            import_path: Path to import directory
            restore_from_backup: If True, restore from backup instead of import
        """
        import_dir = Path(import_path)
        
        try:
            # Create backup before import
            self._create_backup()
            
            # Import corrections file
            corrections_import = import_dir / "user_corrections.pkl"
            if corrections_import.exists():
                shutil.copy2(corrections_import, self.corrections_file)
                logger.info(f"Imported corrections from {corrections_import}")
            
            # Import style file
            style_import = import_dir / "user_style.pkl"
            if style_import.exists():
                shutil.copy2(style_import, self.style_profile_file)
                logger.info(f"Imported style from {style_import}")
            
            # Import metadata
            state_import = import_dir / "model_state.json"
            if state_import.exists():
                shutil.copy2(state_import, self.model_state_file)
                logger.info(f"Imported metadata from {state_import}")
            
            logger.info(f"Model imported from {import_dir}")
            return True
        except Exception as e:
            logger.error(f"Failed to import model: {e}")
            return False
    
    def restore_backup(self, backup_name: str = None) -> bool:
        """
        Restore model from a backup
        
        Args:
            backup_name: Specific backup name (e.g., "backup_20240115_143045")
                        If None, restores the latest backup
        """
        try:
            backups = sorted(self.backup_dir.glob("backup_*"))
            if not backups:
                logger.warning("No backups found")
                return False
            
            if backup_name:
                backup_path = self.backup_dir / backup_name
                if not backup_path.exists():
                    logger.error(f"Backup {backup_name} not found")
                    return False
            else:
                backup_path = backups[-1]  # Latest backup
            
            # Restore files
            corrections_backup = backup_path / "user_corrections.pkl"
            if corrections_backup.exists():
                shutil.copy2(corrections_backup, self.corrections_file)
            
            style_backup = backup_path / "user_style.pkl"
            if style_backup.exists():
                shutil.copy2(style_backup, self.style_profile_file)
            
            state_backup = backup_path / "model_state.json"
            if state_backup.exists():
                shutil.copy2(state_backup, self.model_state_file)
            
            logger.info(f"Restored model from backup: {backup_path.name}")
            return True
        except Exception as e:
            logger.error(f"Failed to restore backup: {e}")
            return False
    
    def delete_model(self, confirm: bool = False) -> bool:
        """
        Delete all saved model files
        
        Args:
            confirm: Must be True to confirm deletion
        """
        if not confirm:
            logger.warning("Model deletion requires confirmation")
            return False
        
        try:
            # Delete main files
            if self.corrections_file.exists():
                self.corrections_file.unlink()
            if self.style_profile_file.exists():
                self.style_profile_file.unlink()
            if self.model_state_file.exists():
                self.model_state_file.unlink()
            
            # Optionally clear backups (optional)
            # for backup in self.backup_dir.glob("backup_*"):
            #     shutil.rmtree(backup)
            
            logger.info("Model files deleted successfully")
            return True
        except Exception as e:
            logger.error(f"Failed to delete model: {e}")
            return False
    
    def get_backup_list(self) -> list:
        """Get list of available backups"""
        backups = []
        for backup in sorted(self.backup_dir.glob("backup_*")):
            backups.append({
                'name': backup.name,
                'path': str(backup),
                'created': backup.stat().st_mtime
            })
        return backups