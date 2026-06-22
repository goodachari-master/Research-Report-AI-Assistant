// Main Application Controller with Loading Indicators and Training Manager
class ResearchApp {
    constructor() {
        this.modelLoader = null;
        this.spellChecker = null;
        this.autocompleteEngine = null;
        this.editor = null;
        this.trainingManager = null;
        this.ws = null;
        this.correctionCount = 0;
        this.autoSaveInterval = null;
        this.init();
    }
    
    async init() {
        this.showToast('Initializing Research AI Assistant...', 'info');
        
        // Initialize components
        await this.initializeModels();
        this.setupWebSocket();
        this.setupEventListeners();
        this.startAutoSave();
        this.loadSavedDraft();
        
        // Initialize training manager
        this.trainingManager = new TrainingManager(this);
        
        // Load saved model if exists
        await this.loadSavedModel();
        
        this.showToast('Ready! Start writing your report.', 'success');
    }
    
    async initializeModels() {
        const statusDot = document.querySelector('.status-dot');
        const statusText = document.querySelector('.status-indicator span:last-child');
        
        if (statusText) statusText.textContent = 'Loading AI Models...';
        
        try {
            // Check backend health
            const response = await fetch('/api/health');
            if (response.ok) {
                if (statusDot) statusDot.style.background = '#10b981';
                if (statusText) statusText.textContent = 'All Models Ready';
                
                // Initialize components
                this.spellChecker = new SpellChecker();
                this.autocompleteEngine = new AutocompleteEngine();
                this.editor = new EditorManager(this);
                
                // Load correction count
                await this.loadCorrectionCount();
            } else {
                throw new Error('Backend not responding');
            }
        } catch (error) {
            if (statusDot) statusDot.style.background = '#ef4444';
            if (statusText) statusText.textContent = 'Backend Offline - Starting...';
            this.startBackend();
        }
    }
    
    async loadSavedModel() {
        try {
            const response = await fetch('/api/train/load');
            const data = await response.json();
            
            if (data.success && data.has_trained_model) {
                if (this.trainingManager) {
                    this.trainingManager.updateTrainingStatus(data.info);
                }
                this.showToast(`Loaded saved model with ${data.info?.corrections_count || 0} corrections`, 'success');
            } else {
                console.log('No saved model found');
            }
        } catch (error) {
            console.error('Failed to load saved model:', error);
        }
    }
    
    startBackend() {
        this.showToast('Starting backend server...', 'info');
        
        // Try to connect every 2 seconds
        const interval = setInterval(async () => {
            try {
                const response = await fetch('/api/health');
                if (response.ok) {
                    clearInterval(interval);
                    this.initializeModels();
                }
            } catch (error) {
                // Still starting
            }
        }, 2000);
    }
    
    setupWebSocket() {
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = `${protocol}//${window.location.host}/ws/live`;
        
        this.ws = new WebSocket(wsUrl);
        
        this.ws.onopen = () => {
            console.log('WebSocket connected');
            this.showToast('Real-time AI connected', 'success');
        };
        
        this.ws.onmessage = (event) => {
            const data = JSON.parse(event.data);
            this.handleWebSocketMessage(data);
        };
        
        this.ws.onerror = (error) => {
            console.error('WebSocket error:', error);
        };
        
        this.ws.onclose = () => {
            console.log('WebSocket disconnected, reconnecting...');
            setTimeout(() => this.setupWebSocket(), 3000);
        };
    }
    
    handleWebSocketMessage(data) {
        switch(data.type) {
            case 'autocomplete':
                this.displaySuggestions(data.predictions);
                break;
            case 'grammar':
                this.displayGrammarErrors(data.errors);
                break;
            case 'style':
                this.displayStyleTips(data.suggestions);
                break;
            case 'status':
                this.updateAIStatus(data.status, data.message);
                break;
        }
    }
    
    updateAIStatus(status, message) {
        const aiStatus = document.getElementById('aiStatus');
        if (aiStatus) {
            if (status === 'processing') {
                aiStatus.innerHTML = `<span class="loading-spinner" style="width:12px;height:12px;display:inline-block;"></span> ${message}`;
                aiStatus.style.background = '#f59e0b';
                aiStatus.style.color = 'white';
            } else if (status === 'complete') {
                aiStatus.innerHTML = '🤖 AI Active';
                aiStatus.style.background = '';
                aiStatus.style.color = '';
            }
        }
    }
    
    displaySuggestions(predictions) {
        const container = document.getElementById('wordSuggestions');
        if (!container) return;
        
        if (!predictions || predictions.length === 0) {
            container.innerHTML = '<div class="placeholder">No suggestions available</div>';
            return;
        }
        
        container.innerHTML = predictions.map(pred => `
            <div class="suggestion-item" onclick="app.insertSuggestion('${this.escapeHtml(pred)}')">
                ${this.escapeHtml(pred)}
            </div>
        `).join('');
    }
    
    displayGrammarErrors(errors) {
        const container = document.getElementById('grammarSuggestions');
        if (!container) return;
        
        if (!errors || errors.length === 0) {
            container.innerHTML = '<div class="placeholder">✓ No grammar issues found</div>';
            return;
        }
        
        const textarea = document.getElementById('reportText');
        const currentText = textarea ? textarea.value.toLowerCase() : '';
        
        // Filter errors that are still relevant and not already corrected
        const activeErrors = errors.filter(error => {
            return currentText.includes(error.word.toLowerCase());
        });
        
        if (activeErrors.length === 0) {
            container.innerHTML = '<div class="placeholder">✓ No grammar issues found</div>';
            return;
        }
        
        container.innerHTML = activeErrors.map((error, idx) => {
            const errorId = `error_${Date.now()}_${idx}`;
            return `
                <div class="grammar-error" data-error-id="${errorId}" data-word="${this.escapeHtml(error.word)}">
                    <div>
                        <strong>${this.escapeHtml(error.word)}</strong> → ${this.escapeHtml(error.suggestion)}
                        <br>
                        <small>Context: ${this.escapeHtml(error.context)}</small>
                    </div>
                    <button onclick="app.correctWord('${this.escapeHtml(error.word)}', '${this.escapeHtml(error.suggestion)}', '${errorId}')">
                        Correct
                    </button>
                </div>
            `;
        }).join('');
    }
    
    displayStyleTips(style) {
        const container = document.getElementById('styleTips');
        if (!container) return;
        
        if (!style || Object.keys(style).length === 0) {
            container.innerHTML = '<div class="placeholder">Write more to see style analysis</div>';
            return;
        }
        
        let tips = [];
        
        if (style.predicted_remaining_words) {
            tips.push(`
                <div class="style-tip">
                    📏 Predicted sentence length: ${style.predicted_remaining_words} more words
                </div>
            `);
        }
        
        if (style.style) {
            tips.push(`
                <div class="style-tip">
                    ✍️ Writing style: ${style.style === 'academic' ? 'Academic' : 'Concise'}
                </div>
            `);
        }
        
        if (style.suggestions && style.suggestions.length > 0) {
            tips.push(`
                <div class="style-tip">
                    💡 Try: ${this.escapeHtml(style.suggestions[0].suggestion)}
                    <br>
                    <small>Confidence: ${Math.round(style.suggestions[0].confidence * 100)}%</small>
                </div>
            `);
        }
        
        if (style.vocabulary_suggestions && style.vocabulary_suggestions.length > 0) {
            const vocabWords = style.vocabulary_suggestions.slice(0, 3).map(v => v.word).join(', ');
            tips.push(`
                <div class="style-tip">
                    📚 Consider using: ${this.escapeHtml(vocabWords)}
                </div>
            `);
        }
        
        container.innerHTML = tips.join('');
    }
    
    async insertSuggestion(word) {
        const textarea = document.getElementById('reportText');
        if (!textarea) return;
        
        const start = textarea.selectionStart;
        const end = textarea.selectionEnd;
        const text = textarea.value;
        
        // Check if we need to add space
        const beforeChar = text[start - 1] || '';
        const afterChar = text[start] || '';
        const needsSpaceBefore = beforeChar !== ' ' && beforeChar !== '' && start > 0;
        const needsSpaceAfter = afterChar !== ' ' && afterChar !== '' && afterChar !== '.';
        
        let newText = text.substring(0, start);
        if (needsSpaceBefore) newText += ' ';
        newText += word;
        if (needsSpaceAfter) newText += ' ';
        newText += text.substring(end);
        
        textarea.value = newText;
        textarea.focus();
        
        let newCursorPos = start + word.length + (needsSpaceBefore ? 1 : 0);
        if (needsSpaceAfter) newCursorPos += 1;
        textarea.selectionStart = newCursorPos;
        textarea.selectionEnd = newCursorPos;
        
        if (this.editor) {
            this.editor.updateCounts();
            this.editor.triggerAIChecks(newText);
        }
        
        this.showToast(`Inserted: ${word}`, 'success');
    }
    
    async correctWord(wrongWord, correctWord, errorId = null) {
        const textarea = document.getElementById('reportText');
        if (!textarea) return;
        
        const text = textarea.value;
        const context = this.getContextAround(text, wrongWord);
        
        // 1. Immediate UI removal from sidebar
        if (errorId) {
            const errorElement = document.querySelector(`[data-error-id="${errorId}"]`);
            if (errorElement) {
                errorElement.style.opacity = '0';
                errorElement.style.transform = 'translateX(20px)';
                errorElement.style.transition = 'all 0.3s ease';
                setTimeout(() => {
                    errorElement.remove();
                    // If no more errors, show placeholder
                    const container = document.getElementById('grammarSuggestions');
                    if (container && container.children.length === 0) {
                        container.innerHTML = '<div class="placeholder">✓ No grammar issues found</div>';
                    }
                }, 300);
            }
        }
        
        // 2. Replace word in text (case-insensitive, whole word only)
        const regex = new RegExp(`\\b${this.escapeRegex(wrongWord)}\\b`, 'gi');
        let newText = text.replace(regex, correctWord);
        
        // Also handle if the word appears with different capitalization
        const lowerWrong = wrongWord.toLowerCase();
        const lowerCorrect = correctWord.toLowerCase();
        if (lowerWrong !== lowerCorrect) {
            newText = newText.replace(new RegExp(`\\b${this.escapeRegex(lowerWrong)}\\b`, 'gi'), correctWord);
        }
        
        textarea.value = newText;
        
        // 3. Trigger immediate AI sync
        if (this.editor) {
            this.editor.updateCounts();
            // Force a check without debounce
            setTimeout(() => {
                this.editor.triggerAIChecks(newText);
            }, 100);
        }
        
        // 4. Send correction to backend for learning
        try {
            const response = await fetch('/api/correct', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    wrong_word: wrongWord,
                    correct_word: correctWord,
                    context: context
                })
            });
            
            if (response.ok) {
                this.correctionCount++;
                const correctionSpan = document.getElementById('correctionCount');
                if (correctionSpan) correctionSpan.textContent = this.correctionCount;
                this.showToast(`✓ Learned: ${wrongWord} → ${correctWord}`, 'success');
            } else {
                this.showToast(`Correction saved locally`, 'info');
            }
        } catch (error) {
            console.error('Failed to send correction:', error);
            this.showToast(`Correction saved locally`, 'info');
        }
    }
    
    getContextAround(text, word, windowSize = 60) {
        const index = text.toLowerCase().indexOf(word.toLowerCase());
        if (index === -1) return text;
        
        let start = Math.max(0, index - windowSize);
        let end = Math.min(text.length, index + word.length + windowSize);
        
        // Try to expand to full words
        while (start > 0 && text[start] !== ' ') start--;
        while (end < text.length && text[end] !== ' ') end++;
        
        return text.substring(start, end);
    }
    
    async generateReport() {
        const textarea = document.getElementById('reportText');
        if (!textarea) return;
        
        const prompt = textarea.value;
        const format = document.getElementById('formatSelect').value;
        
        if (!prompt.trim()) {
            this.showToast('Please enter some content or topic to generate a report', 'warning');
            return;
        }
        
        const generateBtn = document.getElementById('generateBtn');
        if (generateBtn) {
            generateBtn.disabled = true;
            generateBtn.innerHTML = '<span class="loading-spinner" style="width:16px;height:16px;display:inline-block;"></span> Generating...';
        }
        
        this.updateAIStatus('processing', 'Generating report...');
        
        try {
            const response = await fetch('/api/generate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    prompt: prompt,
                    format_type: format,
                    max_length: 3000
                })
            });
            
            const data = await response.json();
            if (data.success) {
                textarea.value = data.report;
                if (this.editor) this.editor.updateCounts();
                this.updateAIStatus('complete', 'Report generated');
                this.showToast('Report generated successfully!', 'success');
            } else {
                this.showToast('Generation failed: ' + (data.detail || 'Unknown error'), 'error');
                this.updateAIStatus('complete', 'Generation failed');
            }
        } catch (error) {
            this.showToast('Error generating report: ' + error.message, 'error');
            this.updateAIStatus('complete', 'Error');
        } finally {
            if (generateBtn) {
                generateBtn.disabled = false;
                generateBtn.innerHTML = '✨ Generate Full Report';
            }
        }
    }
    
    async analyzeStyle() {
        const textarea = document.getElementById('reportText');
        if (!textarea) return;
        
        const text = textarea.value;
        
        if (text.length < 100) {
            this.showToast('Please write at least 100 characters for style analysis', 'warning');
            return;
        }
        
        this.showToast('Analyzing writing style...', 'info');
        this.updateAIStatus('processing', 'Analyzing style...');
        
        try {
            const response = await fetch('/api/analyze', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ text: text })
            });
            
            const data = await response.json();
            if (data.success) {
                this.displayStyleTips(data.style_analysis);
                
                // Switch to style tab
                const styleTab = document.querySelector('[data-tab="style"]');
                if (styleTab) styleTab.click();
                this.showToast('Style analysis complete', 'success');
                this.updateAIStatus('complete', 'Style analyzed');
            }
        } catch (error) {
            console.error('Style analysis failed:', error);
            this.showToast('Style analysis failed', 'error');
            this.updateAIStatus('complete', 'Analysis failed');
        }
    }
    
    async checkGrammarManually() {
        const textarea = document.getElementById('reportText');
        if (!textarea) return;
        
        const text = textarea.value;
        
        if (text.length < 10) {
            this.showToast('Please write more text to check grammar', 'warning');
            return;
        }
        
        this.showToast('Checking grammar...', 'info');
        this.updateAIStatus('processing', 'Checking grammar...');
        
        try {
            const response = await fetch('/api/grammar', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ text: text })
            });
            
            const data = await response.json();
            if (data.success) {
                this.displayGrammarErrors(data.errors);
                const count = data.errors.length;
                if (count === 0) {
                    this.showToast('No grammar issues found!', 'success');
                } else {
                    this.showToast(`Found ${count} grammar issue${count > 1 ? 's' : ''}`, 'info');
                }
                this.updateAIStatus('complete', 'Grammar checked');
                
                // Switch to grammar tab
                const grammarTab = document.querySelector('[data-tab="grammar"]');
                if (grammarTab && count > 0) grammarTab.click();
            }
        } catch (error) {
            console.error('Grammar check failed:', error);
            this.showToast('Grammar check failed', 'error');
            this.updateAIStatus('complete', 'Check failed');
        }
    }
    
    async loadCorrectionCount() {
        try {
            const response = await fetch('/api/corrections/count');
            const data = await response.json();
            this.correctionCount = data.count || 0;
            const correctionSpan = document.getElementById('correctionCount');
            if (correctionSpan) correctionSpan.textContent = this.correctionCount;
        } catch (error) {
            console.error('Failed to load correction count:', error);
        }
    }
    
    startAutoSave() {
        this.autoSaveInterval = setInterval(() => {
            const textarea = document.getElementById('reportText');
            if (textarea && textarea.value) {
                localStorage.setItem('research_draft', textarea.value);
                const lastSavedSpan = document.getElementById('lastSaved');
                if (lastSavedSpan) {
                    const now = new Date();
                    lastSavedSpan.textContent = `Last saved: ${now.toLocaleTimeString()}`;
                }
            }
        }, 30000);
    }
    
    loadSavedDraft() {
        const saved = localStorage.getItem('research_draft');
        if (saved) {
            const textarea = document.getElementById('reportText');
            if (textarea) {
                textarea.value = saved;
                if (this.editor) this.editor.updateCounts();
                this.showToast('Loaded saved draft', 'info');
            }
        }
    }
    
    clearEditor() {
        if (confirm('Are you sure you want to clear the editor? Unsaved changes will be lost.')) {
            const textarea = document.getElementById('reportText');
            if (textarea) {
                textarea.value = '';
                if (this.editor) this.editor.updateCounts();
                localStorage.removeItem('research_draft');
                
                // Clear suggestions
                const suggestionsContainer = document.getElementById('wordSuggestions');
                if (suggestionsContainer) suggestionsContainer.innerHTML = '<div class="placeholder">Start typing to see suggestions...</div>';
                
                const grammarContainer = document.getElementById('grammarSuggestions');
                if (grammarContainer) grammarContainer.innerHTML = '<div class="placeholder">No grammar issues detected</div>';
                
                const styleContainer = document.getElementById('styleTips');
                if (styleContainer) styleContainer.innerHTML = '<div class="placeholder">Write more to see style analysis</div>';
                
                this.showToast('Editor cleared', 'info');
            }
        }
    }
    
    saveDocument() {
        const textarea = document.getElementById('reportText');
        if (!textarea) return;
        
        const text = textarea.value;
        if (!text.trim()) {
            this.showToast('Nothing to save', 'warning');
            return;
        }
        
        const timestamp = new Date().toISOString().slice(0, 19).replace(/:/g, '-');
        const blob = new Blob([text], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `research_report_${timestamp}.txt`;
        a.click();
        URL.revokeObjectURL(url);
        this.showToast('Document saved', 'success');
    }
    
    setupEventListeners() {
        // Button listeners
        const generateBtn = document.getElementById('generateBtn');
        if (generateBtn) generateBtn.addEventListener('click', () => this.generateReport());
        
        const analyzeBtn = document.getElementById('analyzeBtn');
        if (analyzeBtn) analyzeBtn.addEventListener('click', () => this.analyzeStyle());
        
        const clearBtn = document.getElementById('clearBtn');
        if (clearBtn) clearBtn.addEventListener('click', () => this.clearEditor());
        
        const saveBtn = document.getElementById('saveBtn');
        if (saveBtn) saveBtn.addEventListener('click', () => this.saveDocument());
        
        // Tab switching
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const tabId = btn.dataset.tab;
                document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
                document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
                btn.classList.add('active');
                const tabContent = document.getElementById(`${tabId}Tab`);
                if (tabContent) tabContent.classList.add('active');
            });
        });
        
        // Text formatting
        const boldBtn = document.getElementById('boldBtn');
        if (boldBtn) boldBtn.addEventListener('click', () => this.formatText('bold'));
        
        const italicBtn = document.getElementById('italicBtn');
        if (italicBtn) italicBtn.addEventListener('click', () => this.formatText('italic'));
        
        const underlineBtn = document.getElementById('underlineBtn');
        if (underlineBtn) underlineBtn.addEventListener('click', () => this.formatText('underline'));
        
        // Spell check button
        const spellCheckBtn = document.getElementById('spellCheckBtn');
        if (spellCheckBtn) spellCheckBtn.addEventListener('click', () => this.checkGrammarManually());
        
        // Auto-complete toggle
        const autoCompleteToggle = document.getElementById('autoCompleteToggle');
        if (autoCompleteToggle) {
            autoCompleteToggle.addEventListener('change', (e) => {
                const enabled = e.target.checked;
                this.showToast(`Autocomplete ${enabled ? 'enabled' : 'disabled'}`, 'info');
            });
        }
        
        // Auto-correct toggle
        const autoCorrectToggle = document.getElementById('autoCorrectToggle');
        if (autoCorrectToggle) {
            autoCorrectToggle.addEventListener('change', (e) => {
                const enabled = e.target.checked;
                this.showToast(`Auto-correct ${enabled ? 'enabled' : 'disabled'}`, 'info');
            });
        }
        
        // Keyboard shortcuts
        document.addEventListener('keydown', (e) => {
            // Ctrl+S: Save
            if (e.ctrlKey && e.key === 's') {
                e.preventDefault();
                this.saveDocument();
            }
            // Ctrl+Shift+G: Grammar check
            if (e.ctrlKey && e.shiftKey && e.key === 'G') {
                e.preventDefault();
                this.checkGrammarManually();
            }
            // Ctrl+Shift+S: Style analysis
            if (e.ctrlKey && e.shiftKey && e.key === 'S') {
                e.preventDefault();
                this.analyzeStyle();
            }
            // Ctrl+Shift+A: Autocomplete
            if (e.ctrlKey && e.shiftKey && e.key === 'A') {
                e.preventDefault();
                const textarea = document.getElementById('reportText');
                if (textarea && this.editor) {
                    this.editor.triggerAIChecks(textarea.value);
                }
            }
            // Ctrl+Shift+C: Clear corrections
            if (e.ctrlKey && e.shiftKey && e.key === 'C') {
                e.preventDefault();
                if (this.spellChecker && confirm('Clear all learned corrections?')) {
                    this.spellChecker.clearDictionary();
                    this.correctionCount = 0;
                    document.getElementById('correctionCount').textContent = '0';
                    this.showToast('All corrections cleared', 'info');
                }
            }
        });
    }
    
    formatText(style) {
        const textarea = document.getElementById('reportText');
        if (!textarea) return;
        
        const start = textarea.selectionStart;
        const end = textarea.selectionEnd;
        const selectedText = textarea.value.substring(start, end);
        const fullText = textarea.value;
        
        let prefix = '';
        let suffix = '';
        
        switch(style) {
            case 'bold':
                prefix = '**';
                suffix = '**';
                break;
            case 'italic':
                prefix = '*';
                suffix = '*';
                break;
            case 'underline':
                prefix = '__';
                suffix = '__';
                break;
        }
        
        if (selectedText.length === 0) {
            // No selection, insert placeholder
            const newText = fullText.substring(0, start) + prefix + 'text' + suffix + fullText.substring(end);
            textarea.value = newText;
            textarea.focus();
            textarea.setSelectionRange(start + prefix.length, start + prefix.length + 4);
        } else {
            const isWrapped = selectedText.startsWith(prefix) && selectedText.endsWith(suffix);
            
            let newSelection = '';
            let newStart = start;
            let newEnd = end;
            
            if (isWrapped) {
                newSelection = selectedText.substring(prefix.length, selectedText.length - suffix.length);
                newEnd = start + newSelection.length;
            } else {
                newSelection = `${prefix}${selectedText}${suffix}`;
                newEnd = start + newSelection.length;
            }
            
            const newText = fullText.substring(0, start) + newSelection + fullText.substring(end);
            textarea.value = newText;
            textarea.focus();
            textarea.setSelectionRange(newStart, newEnd);
        }
        
        if (this.editor) this.editor.updateCounts();
    }
    
    sendToWebSocket(action, text) {
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            this.ws.send(JSON.stringify({ action, text }));
        }
    }
    
    showToast(message, type = 'info') {
        const toast = document.getElementById('toast');
        if (!toast) return;
        
        toast.textContent = message;
        toast.className = `toast show ${type}`;
        
        // Add icon based on type
        let icon = 'ℹ️';
        if (type === 'success') icon = '✅';
        if (type === 'error') icon = '❌';
        if (type === 'warning') icon = '⚠️';
        
        toast.innerHTML = `${icon} ${message}`;
        
        setTimeout(() => {
            toast.classList.remove('show');
        }, 3000);
    }
    
    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
    
    escapeRegex(string) {
        return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }
}

// Initialize app when DOM is ready
let app;
document.addEventListener('DOMContentLoaded', () => {
    app = new ResearchApp();
    window.app = app;
});