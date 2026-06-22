// Model Loader - Manages AI model loading and status
class ModelLoader {
    constructor() {
        this.models = {
            main: { status: 'loading', name: 'Mistral 7B', size: '4 GB' },
            autocomplete: { status: 'loading', name: 'Phi-2', size: '2.5 GB' },
            grammar: { status: 'loading', name: 'FLAN-T5-base', size: '1 GB' }
        };
        this.loadingCallbacks = [];
        this.checkInterval = null;
        this.startMonitoring();
    }
    
    async startMonitoring() {
        this.checkInterval = setInterval(() => this.checkStatus(), 3000);
        await this.checkStatus();
    }
    
    async checkStatus() {
        try {
            const response = await fetch('/api/health');
            const data = await response.json();
            
            if (data.success) {
                this.updateModelStatus(data.models);
                this.notifyListeners();
            }
        } catch (error) {
            console.error('Health check failed:', error);
            this.setAllModelsOffline();
        }
    }
    
    updateModelStatus(modelsStatus) {
        if (modelsStatus.mistral) {
            this.models.main.status = modelsStatus.mistral.loaded ? 'ready' : 'loading';
        }
        
        if (modelsStatus.phi2) {
            this.models.autocomplete.status = modelsStatus.phi2.loaded ? 'ready' : 'loading';
        }
        
        if (modelsStatus.flant5) {
            this.models.grammar.status = modelsStatus.flant5.loaded ? 'ready' : 'loading';
        }
        
        this.updateUI();
    }
    
    setAllModelsOffline() {
        this.models.main.status = 'offline';
        this.models.autocomplete.status = 'offline';
        this.models.grammar.status = 'offline';
        this.updateUI();
    }
    
    updateUI() {
        const statusDot = document.querySelector('.status-dot');
        const statusText = document.querySelector('.status-indicator span:last-child');
        
        const allReady = Object.values(this.models).every(m => m.status === 'ready');
        const anyLoading = Object.values(this.models).some(m => m.status === 'loading');
        
        if (statusDot) {
            if (allReady) {
                statusDot.style.background = '#10b981';
            } else if (anyLoading) {
                statusDot.style.background = '#f59e0b';
            } else {
                statusDot.style.background = '#ef4444';
            }
        }
        
        if (statusText) {
            if (allReady) {
                statusText.textContent = 'All Models Ready';
            } else if (anyLoading) {
                const loadingCount = Object.values(this.models).filter(m => m.status === 'loading').length;
                statusText.textContent = `Loading ${loadingCount} model(s)...`;
            } else {
                statusText.textContent = 'Models Offline';
            }
        }
    }
    
    getModelStatus(modelName) {
        switch(modelName) {
            case 'mistral': return this.models.main;
            case 'phi2': return this.models.autocomplete;
            case 'flant5': return this.models.grammar;
            default: return null;
        }
    }
    
    isModelReady(modelName) {
        const status = this.getModelStatus(modelName);
        return status && status.status === 'ready';
    }
    
    areAllModelsReady() {
        return Object.values(this.models).every(m => m.status === 'ready');
    }
    
    onModelsReady(callback) {
        this.loadingCallbacks.push(callback);
        if (this.areAllModelsReady()) {
            callback();
        }
    }
    
    notifyListeners() {
        if (this.areAllModelsReady()) {
            this.loadingCallbacks.forEach(callback => callback());
            this.loadingCallbacks = [];
        }
    }
    
    async waitForModels(timeout = 60000) {
        const start = Date.now();
        while (!this.areAllModelsReady() && (Date.now() - start) < timeout) {
            await new Promise(resolve => setTimeout(resolve, 1000));
        }
        return this.areAllModelsReady();
    }
    
    stopMonitoring() {
        if (this.checkInterval) {
            clearInterval(this.checkInterval);
        }
    }
    
    getModelInfo() {
        return {
            models: this.models,
            allReady: this.areAllModelsReady(),
            timestamp: Date.now()
        };
    }
}