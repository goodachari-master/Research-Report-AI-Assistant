// Training Manager - Handles model training and persistence
class TrainingManager {
    constructor(app) {
        this.app = app;
        this.isTraining = false;
        this.lastTrainingTime = null;
        this.setupTrainingUI();
    }
    
    setupTrainingUI() {
        // Add training button to the sidebar
        const actionsSection = document.querySelector('.actions-section');
        if (actionsSection) {
            const trainButton = document.createElement('button');
            trainButton.id = 'trainBtn';
            trainButton.className = 'btn-train';
            trainButton.innerHTML = '💾 Save & Train Model';
            trainButton.onclick = () => this.saveAndTrain();
            
            const exportButton = document.createElement('button');
            exportButton.id = 'exportBtn';
            exportButton.className = 'btn-export';
            exportButton.innerHTML = '📤 Export Model';
            exportButton.onclick = () => this.exportModel();
            
            const importButton = document.createElement('button');
            importButton.id = 'importBtn';
            importButton.className = 'btn-import';
            importButton.innerHTML = '📥 Import Model';
            importButton.onclick = () => this.importModel();
            
            actionsSection.appendChild(trainButton);
            actionsSection.appendChild(exportButton);
            actionsSection.appendChild(importButton);
        }
        
        // Add training status indicator
        const statusSection = document.querySelector('.status-section');
        if (statusSection) {
            const trainingStatus = document.createElement('div');
            trainingStatus.id = 'trainingStatus';
            trainingStatus.className = 'training-status';
            trainingStatus.innerHTML = `
                <div class="training-info">
                    <span>🧠 Model Status:</span>
                    <span id="modelStatusText">Not trained yet</span>
                </div>
                <div class="training-progress" style="display:none;">
                    <div class="progress-bar"></div>
                </div>
            `;
            statusSection.appendChild(trainingStatus);
        }
        
        // Add CSS for training buttons
        this.addTrainingStyles();
    }
    
    addTrainingStyles() {
        const style = document.createElement('style');
        style.textContent = `
            .btn-train, .btn-export, .btn-import {
                width: 100%;
                padding: 10px;
                margin-bottom: 10px;
                border: none;
                border-radius: 8px;
                cursor: pointer;
                font-weight: 600;
                transition: all 0.3s;
            }
            
            .btn-train {
                background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                color: white;
            }
            
            .btn-train:hover {
                transform: translateY(-2px);
                box-shadow: 0 5px 15px rgba(102, 126, 234, 0.4);
            }
            
            .btn-train:disabled {
                opacity: 0.6;
                cursor: not-allowed;
                transform: none;
            }
            
            .btn-export {
                background: #10b981;
                color: white;
            }
            
            .btn-export:hover {
                background: #059669;
                transform: translateY(-2px);
            }
            
            .btn-import {
                background: #f59e0b;
                color: white;
            }
            
            .btn-import:hover {
                background: #d97706;
                transform: translateY(-2px);
            }
            
            .training-status {
                margin-top: 15px;
                padding: 10px;
                background: rgba(255,255,255,0.1);
                border-radius: 8px;
                font-size: 12px;
            }
            
            .training-info {
                display: flex;
                justify-content: space-between;
                margin-bottom: 8px;
            }
            
            .training-progress {
                margin-top: 8px;
                height: 4px;
                background: rgba(255,255,255,0.2);
                border-radius: 2px;
                overflow: hidden;
            }
            
            .training-progress .progress-bar {
                height: 100%;
                background: linear-gradient(90deg, #667eea, #764ba2);
                width: 0%;
                transition: width 0.3s;
            }
            
            .training-spinner {
                display: inline-block;
                width: 12px;
                height: 12px;
                border: 2px solid rgba(255,255,255,0.3);
                border-radius: 50%;
                border-top-color: white;
                animation: spin 0.6s linear infinite;
                margin-right: 8px;
            }
        `;
        document.head.appendChild(style);
    }
    
    async saveAndTrain() {
        if (this.isTraining) {
            this.app.showToast('Training already in progress...', 'warning');
            return;
        }
        
        this.isTraining = true;
        const trainBtn = document.getElementById('trainBtn');
        const progressDiv = document.querySelector('.training-progress');
        const progressBar = document.querySelector('.training-progress .progress-bar');
        
        if (trainBtn) {
            trainBtn.disabled = true;
            trainBtn.innerHTML = '<span class="training-spinner"></span> Saving Model...';
        }
        
        if (progressDiv) progressDiv.style.display = 'block';
        
        // Animate progress
        let progress = 0;
        const progressInterval = setInterval(() => {
            progress += 10;
            if (progressBar && progress <= 90) {
                progressBar.style.width = `${progress}%`;
            }
        }, 300);
        
        try {
            // Send training request to backend
            const response = await fetch('/api/train/save', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    save_corrections: true,
                    save_style: true
                })
            });
            
            const data = await response.json();
            
            clearInterval(progressInterval);
            
            if (progressBar) progressBar.style.width = '100%';
            
            if (data.success) {
                this.lastTrainingTime = new Date();
                this.updateTrainingStatus(data.info);
                this.app.showToast(`Model saved! ${data.info.corrections_count} corrections learned`, 'success');
            } else {
                this.app.showToast('Failed to save model: ' + (data.error || 'Unknown error'), 'error');
            }
        } catch (error) {
            clearInterval(progressInterval);
            this.app.showToast('Error saving model: ' + error.message, 'error');
        } finally {
            setTimeout(() => {
                if (progressDiv) progressDiv.style.display = 'none';
                if (progressBar) progressBar.style.width = '0%';
                if (trainBtn) {
                    trainBtn.disabled = false;
                    trainBtn.innerHTML = '💾 Save & Train Model';
                }
                this.isTraining = false;
            }, 1000);
        }
    }
    
    async updateTrainingStatus(info) {
        const statusText = document.getElementById('modelStatusText');
        if (statusText && info) {
            const lastTrained = info.last_trained ? new Date(info.last_trained).toLocaleString() : 'Never';
            statusText.innerHTML = `
                <span>✅ Trained</span>
                <small style="display:block; font-size:10px; opacity:0.7;">
                    ${info.corrections_count} corrections | Last: ${lastTrained}
                </small>
            `;
        } else if (statusText) {
            statusText.textContent = 'Not trained yet';
        }
    }
    
    async exportModel() {
        try {
            const response = await fetch('/api/train/export', {
                method: 'POST'
            });
            
            const data = await response.json();
            
            if (data.success) {
                // Create download link
                const downloadUrl = `/api/train/download/${data.filename}`;
                const a = document.createElement('a');
                a.href = downloadUrl;
                a.download = data.filename;
                a.click();
                
                this.app.showToast('Model exported successfully', 'success');
            } else {
                this.app.showToast('No trained model to export', 'warning');
            }
        } catch (error) {
            this.app.showToast('Error exporting model: ' + error.message, 'error');
        }
    }
    
    async importModel() {
        // Create file input
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.zip';
        
        input.onchange = async (e) => {
            const file = e.target.files[0];
            if (!file) return;
            
            const formData = new FormData();
            formData.append('model_file', file);
            
            this.app.showToast('Importing model...', 'info');
            
            try {
                const response = await fetch('/api/train/import', {
                    method: 'POST',
                    body: formData
                });
                
                const data = await response.json();
                
                if (data.success) {
                    this.app.showToast(`Model imported: ${data.info.corrections_count} corrections loaded`, 'success');
                    // Reload the page to apply imported model
                    setTimeout(() => window.location.reload(), 1500);
                } else {
                    this.app.showToast('Failed to import model: ' + (data.error || 'Unknown error'), 'error');
                }
            } catch (error) {
                this.app.showToast('Error importing model: ' + error.message, 'error');
            }
        };
        
        input.click();
    }
    
    async loadSavedModel() {
        try {
            const response = await fetch('/api/train/load');
            const data = await response.json();
            
            if (data.success && data.has_trained_model) {
                this.updateTrainingStatus(data.info);
                this.app.showToast(`Loaded saved model with ${data.info.corrections_count} corrections`, 'success');
            } else {
                console.log('No saved model found');
            }
        } catch (error) {
            console.error('Failed to load saved model:', error);
        }
    }
}