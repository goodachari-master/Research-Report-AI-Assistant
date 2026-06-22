// Spell Checker and Grammar Correction Module
class SpellChecker {
    constructor() {
        this.userDictionary = new Map();
        this.correctionHistory = [];
        this.isChecking = false;
        this.loadUserDictionary();
        this.setupAPI();
    }
    
    async setupAPI() {
        this.apiUrl = '/api/grammar';
        this.correctionUrl = '/api/correct';
    }
    
    loadUserDictionary() {
        const saved = localStorage.getItem('user_dictionary');
        if (saved) {
            try {
                const dict = JSON.parse(saved);
                this.userDictionary = new Map(Object.entries(dict));
                console.log(`Loaded ${this.userDictionary.size} user corrections`);
            } catch (e) {
                console.error('Failed to load user dictionary:', e);
            }
        }
    }
    
    saveUserDictionary() {
        const dict = Object.fromEntries(this.userDictionary);
        localStorage.setItem('user_dictionary', JSON.stringify(dict));
    }
    
    async checkText(text) {
        if (this.isChecking) {
            return { errors: [], corrected: text, success: false };
        }
        
        if (!text || text.length < 10) {
            return { errors: [], corrected: text, success: true };
        }
        
        this.isChecking = true;
        
        try {
            const response = await fetch(this.apiUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ text: text.substring(0, 1000) })
            });
            
            const data = await response.json();
            
            if (data.success) {
                const errors = data.errors.filter(error => {
                    return !this.userDictionary.has(error.word.toLowerCase());
                });
                
                errors.forEach(error => {
                    const userCorrection = this.userDictionary.get(error.word.toLowerCase());
                    if (userCorrection) {
                        error.suggestion = userCorrection.correct;
                        error.isUserCorrected = true;
                    }
                });
                
                return {
                    errors: errors,
                    corrected: data.corrected,
                    success: true
                };
            }
        } catch (error) {
            console.error('Grammar check error:', error);
            return { errors: [], corrected: text, success: false, error: error.message };
        } finally {
            this.isChecking = false;
        }
        
        return { errors: [], corrected: text, success: false };
    }
    
    async checkWord(word, context) {
        if (this.userDictionary.has(word.toLowerCase())) {
            const correction = this.userDictionary.get(word.toLowerCase());
            return {
                isCorrect: false,
                suggestion: correction.correct,
                confidence: 1.0,
                isUserCorrected: true
            };
        }
        
        try {
            const response = await fetch(this.apiUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ text: context })
            });
            
            const data = await response.json();
            if (data.success) {
                const error = data.errors.find(e => e.word === word);
                if (error) {
                    return {
                        isCorrect: false,
                        suggestion: error.suggestion,
                        confidence: 0.8,
                        context: error.context
                    };
                }
            }
        } catch (error) {
            console.error('Word check error:', error);
        }
        
        return { isCorrect: true };
    }
    
    async learnCorrection(wrong, correct, context) {
        const wrongLower = wrong.toLowerCase();
        
        this.userDictionary.set(wrongLower, {
            correct: correct,
            context: context,
            timestamp: Date.now(),
            count: (this.userDictionary.get(wrongLower)?.count || 0) + 1
        });
        
        this.correctionHistory.push({
            wrong: wrong,
            correct: correct,
            context: context,
            timestamp: Date.now()
        });
        
        if (this.correctionHistory.length > 1000) {
            this.correctionHistory.shift();
        }
        
        this.saveUserDictionary();
        
        try {
            const response = await fetch(this.correctionUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    wrong_word: wrong,
                    correct_word: correct,
                    context: context
                })
            });
            
            if (response.ok) {
                console.log(`Learned correction: ${wrong} → ${correct}`);
                
                if (this.correctionHistory.length % 10 === 0) {
                    this.requestModelFineTune();
                }
            }
        } catch (error) {
            console.error('Failed to send correction to backend:', error);
        }
    }
    
    async requestModelFineTune() {
        try {
            const response = await fetch('/api/fine-tune', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    corrections: this.correctionHistory.slice(-50)
                })
            });
            
            if (response.ok) {
                console.log('Model fine-tuning requested');
            }
        } catch (error) {
            console.error('Fine-tune request failed:', error);
        }
    }
    
    getCorrectionStats() {
        const totalCorrections = this.userDictionary.size;
        const frequentCorrections = Array.from(this.userDictionary.entries())
            .filter(([_, data]) => data.count > 1)
            .length;
        
        return {
            totalCorrections: totalCorrections,
            frequentCorrections: frequentCorrections,
            historySize: this.correctionHistory.length
        };
    }
    
    async exportDictionary() {
        const dict = Object.fromEntries(this.userDictionary);
        const dataStr = JSON.stringify(dict, null, 2);
        const blob = new Blob([dataStr], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `user_dictionary_${new Date().toISOString().slice(0,19)}.json`;
        a.click();
        URL.revokeObjectURL(url);
    }
    
    async importDictionary(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (e) => {
                try {
                    const dict = JSON.parse(e.target.result);
                    for (const [word, data] of Object.entries(dict)) {
                        this.userDictionary.set(word.toLowerCase(), data);
                    }
                    this.saveUserDictionary();
                    resolve({ success: true, count: Object.keys(dict).length });
                } catch (error) {
                    reject(error);
                }
            };
            reader.onerror = reject;
            reader.readAsText(file);
        });
    }
    
    clearDictionary() {
        this.userDictionary.clear();
        this.correctionHistory = [];
        this.saveUserDictionary();
        localStorage.removeItem('user_dictionary');
    }
}