// Autocomplete Engine for real-time word and sentence completion
class AutocompleteEngine {
    constructor() {
        this.cache = new Map();
        this.sentenceCache = new Map();
        this.contextHistory = [];
        this.setupAPI();
    }
    
    async setupAPI() {
        this.autocompleteUrl = '/api/autocomplete';
        this.continueUrl = '/api/continue';
    }
    
    async getPredictions(text, numPredictions = 5) {
        if (!text || text.length < 3) return [];
        
        const cacheKey = `${text}_${numPredictions}`;
        if (this.cache.has(cacheKey)) {
            return this.cache.get(cacheKey);
        }
        
        try {
            const response = await fetch(this.autocompleteUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    text: text,
                    num_predictions: numPredictions
                })
            });
            
            const data = await response.json();
            if (data.success && data.predictions) {
                this.cache.set(cacheKey, data.predictions);
                setTimeout(() => this.cache.delete(cacheKey), 10000);
                return data.predictions;
            }
        } catch (error) {
            console.error('Autocomplete error:', error);
        }
        
        return [];
    }
    
    async getSentenceCompletion(text, maxTokens = 50) {
        if (!text || text.length < 10) return '';
        
        if (this.sentenceCache.has(text)) {
            return this.sentenceCache.get(text);
        }
        
        try {
            const response = await fetch(this.continueUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    context: text,
                    max_tokens: maxTokens
                })
            });
            
            const data = await response.json();
            if (data.success && data.continuation) {
                this.sentenceCache.set(text, data.continuation);
                setTimeout(() => this.sentenceCache.delete(text), 30000);
                return data.continuation;
            }
        } catch (error) {
            console.error('Sentence completion error:', error);
        }
        
        return '';
    }
    
    async getSmartSuggestions(text, cursorPosition) {
        const context = this.getContext(text, cursorPosition);
        const currentWord = this.getCurrentWord(text, cursorPosition);
        
        if (!currentWord || currentWord.length < 2) {
            return [];
        }
        
        const predictions = await this.getPredictions(context, 5);
        
        const filtered = predictions.filter(pred => 
            pred.toLowerCase().startsWith(currentWord.toLowerCase())
        );
        
        return filtered.length > 0 ? filtered : predictions;
    }
    
    async getPhraseCompletion(text, cursorPosition) {
        const beforeCursor = text.substring(0, cursorPosition);
        const lastWords = this.getLastNWords(beforeCursor, 5);
        
        if (lastWords.length < 2) return '';
        
        const completion = await this.getSentenceCompletion(lastWords, 30);
        return completion;
    }
    
    getContext(text, cursorPosition, windowSize = 100) {
        const start = Math.max(0, cursorPosition - windowSize);
        return text.substring(start, cursorPosition);
    }
    
    getCurrentWord(text, cursorPosition) {
        const before = text.substring(0, cursorPosition);
        const match = before.match(/[a-zA-Z0-9_]+$/);
        return match ? match[0] : '';
    }
    
    getLastNWords(text, n) {
        const words = text.trim().split(/\s+/);
        return words.slice(-n).join(' ');
    }
    
    updateContextHistory(text) {
        this.contextHistory.push({
            text: text,
            timestamp: Date.now()
        });
        
        if (this.contextHistory.length > 50) {
            this.contextHistory.shift();
        }
    }
    
    getSimilarContexts(text, limit = 5) {
        const words = new Set(text.toLowerCase().split(/\s+/));
        
        const similar = this.contextHistory
            .map(ctx => {
                const ctxWords = new Set(ctx.text.toLowerCase().split(/\s+/));
                const intersection = new Set([...words].filter(x => ctxWords.has(x)));
                const similarity = intersection.size / Math.max(words.size, ctxWords.size);
                return { context: ctx.text, similarity: similarity };
            })
            .filter(item => item.similarity > 0.3)
            .sort((a, b) => b.similarity - a.similarity)
            .slice(0, limit);
        
        return similar;
    }
    
    clearCache() {
        this.cache.clear();
        this.sentenceCache.clear();
        console.log('Autocomplete cache cleared');
    }
}