// Editor Manager - Handles text editing and real-time updates with loading indicators
class EditorManager {
    constructor(app) {
        this.app = app;
        this.textarea = document.getElementById('reportText');
        this.debounceTimer = null;
        this.lastCursorPosition = { line: 1, col: 1 };
        this.lastProcessedText = '';
        this.setupEditor();
    }
    
    setupEditor() {
        // Input event for real-time processing
        this.textarea.addEventListener('input', (e) => this.onInput(e));
        
        // Keydown for special handling
        this.textarea.addEventListener('keydown', (e) => this.onKeydown(e));
        
        // Click for cursor position
        this.textarea.addEventListener('click', () => this.updateCursorPosition());
        
        // Selection change
        this.textarea.addEventListener('select', () => this.updateCursorPosition());
        
        // Scroll sync
        this.textarea.addEventListener('scroll', () => this.syncScroll());
        
        // Initial counts
        this.updateCounts();
        this.updateCursorPosition();
    }
    
    onInput(event) {
        this.updateCounts();
        this.updateCursorPosition();
        
        const text = event.target.value;
        
        // Only trigger if text has changed significantly
        if (Math.abs(text.length - this.lastProcessedText.length) < 3 && text === this.lastProcessedText) {
            return;
        }
        
        this.lastProcessedText = text;
        
        // Debounce AI calls to avoid overwhelming the backend
        clearTimeout(this.debounceTimer);
        this.debounceTimer = setTimeout(() => {
            this.triggerAIChecks(text);
        }, 800);
    }
    
    triggerAIChecks(text) {
        if (!text || text.length < 3) return;
        
        const autoCompleteEnabled = document.getElementById('autoCompleteToggle').checked;
        const autoCorrectEnabled = document.getElementById('autoCorrectToggle').checked;
        
        // Get current word for autocomplete
        if (autoCompleteEnabled) {
            const cursorPos = this.textarea.selectionStart;
            const currentWord = this.getCurrentWord(text, cursorPos);
            if (currentWord && currentWord.length > 2) {
                this.showSuggestionsLoading();
                this.app.sendToWebSocket('autocomplete', text);
            }
        }
        
        // Check grammar
        if (autoCorrectEnabled && text.length > 5) {
            this.showGrammarLoading();
            this.app.sendToWebSocket('grammar', text);
        }
        
        // Style analysis (less frequent)
        if (text.length > 200 && Math.random() < 0.3) {
            this.app.sendToWebSocket('style', text);
        }
    }
    
    showSuggestionsLoading() {
        const container = document.getElementById('wordSuggestions');
        if (container) {
            container.innerHTML = `
                <div class="suggestion-item loading">
                    <div class="loading-spinner" style="width:14px;height:14px;display:inline-block;margin-right:8px;"></div>
                    Getting suggestions...
                </div>
            `;
        }
    }
    
    showGrammarLoading() {
        const container = document.getElementById('grammarSuggestions');
        if (container) {
            container.innerHTML = `
                <div class="grammar-error loading">
                    <div class="loading-spinner" style="width:14px;height:14px;display:inline-block;margin-right:8px;"></div>
                    Checking grammar...
                </div>
            `;
        }
    }
    
    onKeydown(event) {
        // Tab key for autocomplete
        if (event.key === 'Tab') {
            event.preventDefault();
            const suggestion = document.querySelector('.suggestion-item:not(.loading)');
            if (suggestion && suggestion.textContent && !suggestion.textContent.includes('Getting suggestions')) {
                const word = suggestion.textContent;
                this.app.insertSuggestion(word);
            }
        }
        
        // Ctrl+Enter for sentence completion
        if (event.key === 'Enter' && event.ctrlKey) {
            event.preventDefault();
            const text = this.textarea.value;
            const cursorPos = this.textarea.selectionStart;
            const currentSentence = this.getCurrentSentence(text, cursorPos);
            
            if (currentSentence && currentSentence.length > 10) {
                this.completeSentence(currentSentence);
            }
        }
        
        // Alt+G for grammar check
        if (event.altKey && event.key === 'g') {
            event.preventDefault();
            this.app.checkGrammarManually();
        }
        
        // Alt+A for autocomplete
        if (event.altKey && event.key === 'a') {
            event.preventDefault();
            const text = this.textarea.value;
            const cursorPos = this.textarea.selectionStart;
            const currentWord = this.getCurrentWord(text, cursorPos);
            if (currentWord && currentWord.length > 2) {
                this.showSuggestionsLoading();
                this.app.sendToWebSocket('autocomplete', text);
            }
        }
        
        // Backspace handling for learning
        if (event.key === 'Backspace') {
            this.handleBackspace();
        }
    }
    
    async completeSentence(sentence) {
        this.app.showToast('Completing sentence...', 'info');
        
        try {
            const response = await fetch('/api/continue', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    context: sentence,
                    max_tokens: 50
                })
            });
            
            const data = await response.json();
            if (data.success && data.continuation) {
                const textarea = this.textarea;
                const cursorPos = textarea.selectionStart;
                const newText = textarea.value.substring(0, cursorPos) + 
                               ' ' + data.continuation + 
                               textarea.value.substring(cursorPos);
                
                textarea.value = newText;
                this.updateCounts();
                this.app.showToast('Sentence completed', 'success');
            }
        } catch (error) {
            console.error('Sentence completion error:', error);
            this.app.showToast('Failed to complete sentence', 'error');
        }
    }
    
    handleBackspace() {
        // Check if we're deleting a corrected word
        const text = this.textarea.value;
        const cursorPos = this.textarea.selectionStart;
        const word = this.getPreviousWord(text, cursorPos);
        
        if (word && word.length > 2) {
            // Small delay to check if correction was removed
            setTimeout(() => {
                const newText = this.textarea.value;
                if (!newText.includes(word)) {
                    console.log('User deleted word:', word);
                }
            }, 100);
        }
    }
    
    getCurrentWord(text, cursorPos) {
        const before = text.substring(0, cursorPos);
        const match = before.match(/[a-zA-Z0-9_]+$/);
        return match ? match[0] : '';
    }
    
    getPreviousWord(text, cursorPos) {
        const before = text.substring(0, cursorPos);
        const words = before.trim().split(/\s+/);
        return words[words.length - 1] || '';
    }
    
    getCurrentSentence(text, cursorPos) {
        const before = text.substring(0, cursorPos);
        const sentences = before.split(/[.!?]+/);
        return sentences[sentences.length - 1] || '';
    }
    
    updateCounts() {
        const text = this.textarea.value;
        
        // Word count
        const words = text.trim().split(/\s+/).filter(w => w.length > 0);
        const wordCountSpan = document.getElementById('wordCount');
        if (wordCountSpan) wordCountSpan.textContent = words.length;
        
        // Character count
        const charCountSpan = document.getElementById('charCount');
        if (charCountSpan) charCountSpan.textContent = text.length;
        
        // Sentence count
        const sentences = text.split(/[.!?]+/).filter(s => s.trim().length > 0);
        const sentenceCountSpan = document.getElementById('sentenceCount');
        if (sentenceCountSpan) sentenceCountSpan.textContent = sentences.length;
        
        // Paragraph count
        const paragraphs = text.split(/\n\s*\n/).filter(p => p.trim().length > 0);
        const paragraphCountSpan = document.getElementById('paragraphCount');
        if (paragraphCountSpan) paragraphCountSpan.textContent = paragraphs.length;
    }
    
    updateCursorPosition() {
        const text = this.textarea.value;
        const cursorPos = this.textarea.selectionStart;
        
        // Calculate line and column
        const beforeCursor = text.substring(0, cursorPos);
        const lines = beforeCursor.split('\n');
        const line = lines.length;
        const col = lines[lines.length - 1].length + 1;
        
        const cursorPosSpan = document.getElementById('cursorPosition');
        if (cursorPosSpan) cursorPosSpan.textContent = `Line: ${line}, Col: ${col}`;
    }
    
    syncScroll() {
        // Sync suggestions panel scroll with editor if needed
        const scrollPercent = this.textarea.scrollTop / (this.textarea.scrollHeight - this.textarea.clientHeight);
        const suggestionsPanel = document.querySelector('.panel-content');
        if (suggestionsPanel) {
            suggestionsPanel.scrollTop = scrollPercent * (suggestionsPanel.scrollHeight - suggestionsPanel.clientHeight);
        }
    }
    
    getText() {
        return this.textarea.value;
    }
    
    setText(text) {
        this.textarea.value = text;
        this.updateCounts();
    }
    
    insertAtCursor(text) {
        const start = this.textarea.selectionStart;
        const end = this.textarea.selectionEnd;
        const currentText = this.textarea.value;
        
        this.textarea.value = currentText.substring(0, start) + text + currentText.substring(end);
        this.textarea.focus();
        this.textarea.selectionStart = start + text.length;
        this.textarea.selectionEnd = start + text.length;
        
        this.updateCounts();
    }
}