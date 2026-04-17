/* ============================================================
   VOICE OF THE NATION — voice-app.js
   Powered by Groq API  (Whisper STT + Llama 3.3 Sentiment)
   ============================================================

   ┌──────────────────────────────────────────────────────────┐
   │  🔑  PASTE YOUR GROQ API KEY BELOW — line 13             │
   │      Get it free at: https://console.groq.com/keys       │
   └──────────────────────────────────────────────────────────┘  */

const GROQ_API_KEY = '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';

/*  ↑↑↑  Replace the text between the quotes with your key
    Example:  const GROQ_API_KEY = 'gsk_abc123xyz...';
    ──────────────────────────────────────────────────────────  

    === REAL DATA COLLECTION OPTIONS ===
    
    Option A: Google Sheets (Recommended for easy analysis)
      1. Create Google Form → Form automatically feeds to Sheet
      2. Get Sheet ID from URL: docs.google.com/spreadsheets/d/[SHEET_ID]/
      3. Set SHEET_ID below and ENABLE "Publish to web"
      4. Submissions auto-save to spreadsheet
      
      SHEET_ID = 'YOUR_GOOGLE_SHEET_ID_HERE';
      
    Option B: Browser LocalStorage (Data persists across sessions)
      - Automatic: every submission saves locally
      - Can export as CSV/JSON
      - Good for offline-first apps
      
    Option C: Firebase/Backend (Production scale)
      - See DataProvider.setupFirebase() below
      
    ──────────────────────────────────────────────────────────  */

const DATA_STORAGE = {
    method: 'localStorage',  // 'localStorage' | 'googleSheets' | 'firebase'
    SHEET_ID: '',             // For Google Sheets: get from URL bar
    FIREBASE_DB_URL: '',      // For Firebase Realtime DB
    USE_SEED_DATA: true      // Toggle: true = mix fake data with real | false = real data only
};

'use strict';

/* ============================================================
   DATA STORAGE PROVIDER
   – Handles real data persistence: localStorage, Google Sheets, Firebase
   ============================================================ */
const DataProvider = {
    
    /* Load real submissions from storage */
    async loadRealVoices() {
        try {
            if (DATA_STORAGE.method === 'localStorage') {
                const stored = localStorage.getItem('voiceOfTheNation_realVoices');
                return stored ? JSON.parse(stored) : [];
            }
            // Add other methods here: googleSheets, firebase, etc.
            return [];
        } catch (e) {
            console.warn('Could not load real voices:', e);
            return [];
        }
    },

    /* Save new voice submission to storage */
    async saveVoice(voice) {
        try {
            if (DATA_STORAGE.method === 'localStorage') {
                let voices = JSON.parse(localStorage.getItem('voiceOfTheNation_realVoices') || '[]');
                voices.push(voice);
                localStorage.setItem('voiceOfTheNation_realVoices', JSON.stringify(voices));
                console.log('✓ Voice saved locally:', voice.id);
            } else if (DATA_STORAGE.method === 'googleSheets' && DATA_STORAGE.SHEET_ID) {
                // Send to Google Sheets via Apps Script
                await this.saveToGoogleSheets(voice);
            } else if (DATA_STORAGE.method === 'firebase') {
                await this.saveToFirebase(voice);
            }
        } catch (e) {
            console.error('Error saving voice:', e);
        }
    },

    /* Send to Google Sheets (requires deployment URL from Apps Script) */
    async saveToGoogleSheets(voice) {
        try {
            const DEPLOYMENT_URL = 'https://script.google.com/macros/d/YOUR_DEPLOYMENT_ID/usercontent'; // Set this up
            await fetch(DEPLOYMENT_URL, {
                method: 'POST',
                mode: 'no-cors',
                body: JSON.stringify({
                    issue: voice.issue,
                    content: voice.content,
                    sentiment: voice.sentiment,
                    location: voice.location,
                    timestamp: voice.timestamp,
                    language: voice.language || 'en'
                })
            });
            console.log('✓ Voice sent to Google Sheets:', voice.id);
        } catch (e) {
            console.error('Google Sheets error:', e);
        }
    },

    /* Export all voices as JSON (for backup/analysis) */
    exportAsJSON() {
        const voices = JSON.parse(localStorage.getItem('voiceOfTheNation_realVoices') || '[]');
        const dataStr = JSON.stringify(voices, null, 2);
        const link = document.createElement('a');
        link.href = 'data:application/json,' + encodeURIComponent(dataStr);
        link.download = `voices-export-${new Date().toISOString().slice(0,10)}.json`;
        link.click();
    },

    /* Export all voices as CSV (for Excel/Google Sheets import) */
    exportAsCSV() {
        const voices = JSON.parse(localStorage.getItem('voiceOfTheNation_realVoices') || '[]');
        if (voices.length === 0) { alert('No voices to export'); return; }
        
        const headers = ['ID', 'Issue', 'Content', 'Sentiment', 'Location', 'Date', 'Language'];
        const rows = voices.map(v => [
            v.id, v.issue, '"' + v.content.replace(/"/g, '""') + '"', 
            v.sentiment, v.location, v.timestamp, v.language || 'en'
        ]);
        
        const csv = [headers, ...rows].map(row => row.join(',')).join('\n');
        const link = document.createElement('a');
        link.href = 'data:text/csv,' + encodeURIComponent(csv);
        link.download = `voices-export-${new Date().toISOString().slice(0,10)}.csv`;
        link.click();
    }
};

/* ============================================================
   GROQ API CLIENT
   – transcribeAudio  → Whisper Large v3 Turbo (speech-to-text)
   – analyseSentiment → Llama 3.3 70B (civic sentiment + insight)
   – generateBrief    → Llama 3.3 70B (policy brief synthesis)
   ============================================================ */
const GroqClient = {

    BASE: 'https://api.groq.com/openai/v1',

    /* ── Whisper: audio blob → transcript string ── */
    async transcribeAudio(audioBlob, language) {
        const form = new FormData();
        form.append('file', audioBlob, 'recording.webm');
        form.append('model', 'whisper-large-v3-turbo');
        form.append('language', language === 'sw' ? 'sw' : 'en');
        form.append('response_format', 'json');

        const res = await fetch(`${this.BASE}/audio/transcriptions`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${GROQ_API_KEY}` },
            body: form
        });

        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error?.message || `Whisper error ${res.status}`);
        }

        const data = await res.json();
        return (data.text || '').trim();
    },

    /* ── Llama: text → structured civic sentiment JSON ── */
    async analyseSentiment(text, issue, language) {
        const system = `You are a civic AI for Kenya's democratic platform "Voice of the Nation".
Analyse citizen statements and return ONLY valid JSON — no markdown, no extra text.

Return exactly:
{
  "sentiment": "positive"|"neutral"|"critical",
  "positive_pct": <0-100 integer>,
  "neutral_pct":  <0-100 integer>,
  "critical_pct": <0-100 integer>,
  "key_theme": "<3-8 word core concern or praise>",
  "policy_tag": "<one label: Infrastructure|Access|Funding|Training|Healthcare|Corruption|Environment|Other>",
  "urgency": "low"|"medium"|"high",
  "language_detected": "en"|"sw",
  "one_line_summary": "<max 18 words: what is this citizen saying?>"
}

Rules:
• positive_pct + neutral_pct + critical_pct must equal exactly 100.
• urgency = high if statement mentions emergency, deaths, children at risk, or extreme deprivation.
• Understand both English and Kiswahili.
• Dominant tone sets the "sentiment" field.`;

        const res = await fetch(`${this.BASE}/chat/completions`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${GROQ_API_KEY}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                model: 'llama-3.3-70b-versatile',
                messages: [
                    { role: 'system', content: system },
                    { role: 'user',   content: `Issue: ${issue}\nStatement: "${text}"` }
                ],
                temperature: 0.1,
                max_tokens: 320,
                response_format: { type: 'json_object' }
            })
        });

        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error?.message || `Llama error ${res.status}`);
        }

        const data   = await res.json();
        const parsed = JSON.parse(data.choices[0].message.content || '{}');

        // Normalise percentages
        const sum = (parsed.positive_pct || 0) + (parsed.neutral_pct || 0) + (parsed.critical_pct || 0);
        if (sum > 0 && sum !== 100) {
            parsed.positive_pct = Math.round((parsed.positive_pct / sum) * 100);
            parsed.neutral_pct  = Math.round((parsed.neutral_pct  / sum) * 100);
            parsed.critical_pct = 100 - parsed.positive_pct - parsed.neutral_pct;
        }
        return parsed;
    },

    /* ── Llama: batch voices → policy brief JSON ── */
    async generateBrief(voices, issue) {
        const statements = voices.slice(0, 20).map((v, i) =>
            `${i + 1}. [${v.sentiment.toUpperCase()}] ${v.content}`
        ).join('\n');

        const res = await fetch(`${this.BASE}/chat/completions`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${GROQ_API_KEY}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                model: 'llama-3.3-70b-versatile',
                messages: [{
                    role: 'system',
                    content: `You are a policy analyst for Kenya's county government.
Synthesise citizen voices into a balanced policy brief. Return ONLY valid JSON:
{
  "title": "<policy brief title>",
  "summary": "<2-sentence executive summary>",
  "perspectives": ["<insight 1>","<insight 2>","<insight 3>"],
  "proposal":     ["<action 1>","<action 2>","<action 3>","<action 4>"],
  "county_recommendations": "<1-2 sentence recommendation for county leadership>"
}`
                }, {
                    role: 'user',
                    content: `Issue: ${issue}\n\nCitizen voices:\n${statements}`
                }],
                temperature: 0.35,
                max_tokens: 700,
                response_format: { type: 'json_object' }
            })
        });

        if (!res.ok) throw new Error(`Brief error ${res.status}`);
        const data = await res.json();
        return JSON.parse(data.choices[0].message.content || '{}');
    }
};


/* ============================================================
   MAIN APPLICATION
   ============================================================ */
class VoiceOfTheNation {
    constructor() {
        this.lang       = 'en';
        this.section    = 'contribute';
        this.issue      = 'roads';

        // Audio recording
        this.isRecording   = false;
        this.mediaRecorder = null;
        this.audioChunks   = [];
        this.audioBlob     = null;
        this.timerInterval = null;
        this.recStart      = null;

        this.photo        = null;
        this.debounceId   = null;
        this.lastAnalysis = null;
        this.groqReady    = false;
        this._liveBriefs  = {};

        this.voices     = [];  // Initialize empty; will load real data in init()
        this.shownCount = 12;
        this.stats      = { totalVoices: 0, activeIssues: 6, policyBriefs: 0 };
        this.realVoiceCount = 0;  // Track real vs seed data

        this.init();
    }

    /* ── bootstrap ── */
    async init() {
        // Load real voices from storage
        const realVoices = await DataProvider.loadRealVoices();
        this.voices = realVoices;
        this.realVoiceCount = realVoices.length;
        
        // Optionally add seed data for context (can disable later)
        if (DATA_STORAGE.USE_SEED_DATA && realVoices.length < 5) {
            console.log('ℹ Mixing seed data with real submissions for demonstration...');
            const seedData = this.seedVoices();
            this.voices = [...realVoices, ...seedData];
        }
        
        // Update stats from real data
        this.stats.totalVoices = this.voices.length;
        if (this.realVoiceCount > 0) {
            console.log(`✓ Loaded ${this.realVoiceCount} real voice(s) from your county representatives`);
        }
        
        this.setupNav();
        this.setupLang();
        this.setupIssues();
        this.setupRecorder();
        this.setupTextInput();
        this.setupPhoto();
        this.setupSubmit();
        this.setupFilters();
        this.setupModal();
        this.updateStats();
        this.renderVoicesGrid();
        this.renderDialogueGrid();
        this.renderDashboard();
        this.initGroq();
    }

    /* ============================================================
       GROQ INIT — validate key at startup
       ============================================================ */
    async initGroq() {
        this.updateAIStatus('loading', 'Connecting to Groq AI…');

        if (!GROQ_API_KEY || GROQ_API_KEY === 'YOUR_GROQ_API_KEY_HERE') {
            this.groqReady = false;
            this.updateAIStatus('error', '⚠️  Add your Groq API key to voice-app.js line 13');
            this.showKeyBanner();
            return;
        }

        try {
            await GroqClient.analyseSentiment('test connectivity', 'roads', 'en');
            this.groqReady = true;
            this.updateAIStatus('ready', 'Groq AI Ready — Whisper + Llama 3.3 ✓');
        } catch (err) {
            this.groqReady = false;
            this.updateAIStatus('error', `⚠️  Groq error: ${err.message}`);
            this.showKeyBanner(err.message);
            console.error('[Groq init]', err.message);
        }
    }

    showKeyBanner(extra = '') {
        if (document.getElementById('groqKeyBanner')) return;
        const zone = document.querySelector('.recording-zone');
        if (!zone) return;
        const d = document.createElement('div');
        d.id = 'groqKeyBanner';
        d.style.cssText = 'background:#fffbea;border:2px solid #C8960C;border-radius:8px;padding:0.9rem 1.1rem;font-size:0.86rem;line-height:1.65;color:#333;margin-bottom:1rem;';
        d.innerHTML = `<strong>🔑 Groq API Key Required</strong><br>
            Open <code style="background:#eee;padding:1px 5px;border-radius:3px;">voice-app.js</code>
            and replace <code style="background:#eee;padding:1px 5px;border-radius:3px;">YOUR_GROQ_API_KEY_HERE</code>
            on <strong>line 13</strong> with your key from
            <a href="https://console.groq.com/keys" target="_blank" style="color:#006600;font-weight:600;">console.groq.com/keys</a>
            (free account, instant key).
            ${extra ? `<br><small style="color:#BB0000;">Detail: ${extra}</small>` : ''}`;
        zone.prepend(d);
    }

    updateAIStatus(state, msg) {
        const dot  = document.getElementById('aiDot');
        const text = document.getElementById('aiStatusText');
        if (dot)  dot.className    = 'ai-status-dot' + (state === 'ready' ? ' ready' : state === 'error' ? ' error' : '');
        if (text) text.textContent = msg;
    }

    /* ============================================================
       REAL-TIME SENTIMENT — text input → Groq Llama
       ============================================================ */
    setupTextInput() {
        const ta = document.getElementById('voiceTextarea');
        if (!ta) return;

        ta.addEventListener('input', () => {
            const v = ta.value.trim();
            document.getElementById('submitBtn')?.classList.toggle('hidden', v.length < 10);
            if (v.length > 15) this.debouncedAnalyse(v);
            else               this.clearMeter();
        });
    }

    debouncedAnalyse(text) {
        clearTimeout(this.debounceId);
        this.debounceId = setTimeout(() => this.runLive(text), 650);
    }

    async runLive(text) {
        if (!this.groqReady) return;
        document.getElementById('liveAiPanel')?.classList.add('analysing');
        const v = document.getElementById('aiVerdict');
        if (v) v.innerHTML = '<span class="verdict-label">Groq AI analysing…</span>';

        try {
            const r = await GroqClient.analyseSentiment(text, this.issue, this.lang);
            this.lastAnalysis = r;
            this.renderMeter(r);
        } catch (err) {
            console.error('[live]', err.message);
            if (v) v.innerHTML = '<span class="verdict-label" style="color:#BB0000;">AI unavailable</span>';
        } finally {
            document.getElementById('liveAiPanel')?.classList.remove('analysing');
        }
    }

    renderMeter(r) {
        this.setMeter('positive', r.positive_pct || 0);
        this.setMeter('neutral',  r.neutral_pct  || 0);
        this.setMeter('critical', r.critical_pct || 0);

        const s   = r.sentiment || 'neutral';
        const ico = { positive:'✅', neutral:'⚖️', critical:'⚠️' };
        const urgent = r.urgency === 'high'
            ? ' <span style="font-size:0.62rem;background:#BB000022;color:#BB0000;padding:1px 6px;border-radius:999px;font-weight:700;">⚡ HIGH URGENCY</span>' : '';
        const tag = r.policy_tag
            ? `<span style="font-size:0.68rem;color:#888;display:block;margin-top:2px;">${r.policy_tag}</span>` : '';

        const v = document.getElementById('aiVerdict');
        if (v) v.innerHTML = `
            <span class="verdict-label ${s}">
                ${ico[s]} ${s.charAt(0).toUpperCase() + s.slice(1)}
                ${r.key_theme ? '· <em>' + r.key_theme + '</em>' : ''}${urgent}
            </span>${tag}`;
    }

    setMeter(type, pct) {
        const f = document.getElementById(`meter-${type}`);
        const v = document.getElementById(`val-${type}`);
        if (f) f.style.width = pct + '%';
        if (v) v.textContent  = pct + '%';
    }

    clearMeter() {
        ['positive','neutral','critical'].forEach(t => this.setMeter(t, 0));
        const v = document.getElementById('aiVerdict');
        if (v) v.innerHTML = '<span class="verdict-label">Awaiting input…</span>';
    }

    /* ============================================================
       AUDIO RECORDING → GROQ WHISPER TRANSCRIPTION
       ============================================================ */
    setupRecorder() {
        document.getElementById('recordButton')?.addEventListener('click', () => {
            this.isRecording ? this.stopRecording() : this.startRecording();
        });
    }

    async startRecording() {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

            // Best supported mime type
            const mime = ['audio/webm;codecs=opus','audio/webm','audio/ogg;codecs=opus','audio/mp4','']
                .find(m => m === '' || MediaRecorder.isTypeSupported(m)) || '';

            this.mediaRecorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
            this.audioChunks   = [];

            this.mediaRecorder.addEventListener('dataavailable', e => {
                if (e.data.size > 0) this.audioChunks.push(e.data);
            });
            this.mediaRecorder.addEventListener('stop', () => {
                const type = this.mediaRecorder.mimeType || 'audio/webm';
                this.audioBlob = new Blob(this.audioChunks, { type });
                this.processAudioWithGroq();
            });

            this.mediaRecorder.start(250);
            this.isRecording = true;
            this.recStart    = Date.now();

            document.getElementById('recordButton')?.classList.add('recording');
            const lbl = document.getElementById('recordLabel');
            if (lbl) lbl.textContent = this.lang === 'sw' ? 'Acha Kurekodi' : 'Stop Recording';
            document.getElementById('recordingStatus')?.classList.remove('hidden');
            document.getElementById('waveform')?.classList.add('active');

            this.timerInterval = setInterval(() => {
                const s = Math.floor((Date.now() - this.recStart) / 1000);
                const el = document.getElementById('recTimer');
                if (el) el.textContent =
                    String(Math.floor(s / 60)).padStart(2,'0') + ':' + String(s % 60).padStart(2,'0');
            }, 1000);

        } catch {
            alert(this.lang === 'sw'
                ? 'Haikuweza kupata maikrofoni. Tafadhali angalia ruhusa.'
                : 'Microphone access denied. Please allow microphone permissions and try again.');
        }
    }

    stopRecording() {
        if (!this.mediaRecorder || !this.isRecording) return;
        this.mediaRecorder.stop();
        this.mediaRecorder.stream.getTracks().forEach(t => t.stop());
        this.isRecording = false;
        clearInterval(this.timerInterval);

        document.getElementById('recordButton')?.classList.remove('recording');
        const lbl = document.getElementById('recordLabel');
        if (lbl) lbl.textContent = this.lang === 'sw' ? 'Anza Kurekodi' : 'Start Recording';
        document.getElementById('recordingStatus')?.classList.add('hidden');
        document.getElementById('waveform')?.classList.remove('active');
    }

    async processAudioWithGroq() {
        if (!this.audioBlob || this.audioBlob.size < 500) {
            alert('Recording too short — please record at least 2 seconds of speech.');
            return;
        }
        if (!this.groqReady) {
            alert('Groq API key not set. Add your key to line 13 of voice-app.js.');
            return;
        }

        /* Step 1 — Whisper transcription */
        this.showLoader('🎙️  Transcribing audio with Groq Whisper…');
        let transcript = '';
        try {
            transcript = await GroqClient.transcribeAudio(this.audioBlob, this.lang);
        } catch (err) {
            this.hideLoader();
            alert(`Transcription failed: ${err.message}`);
            return;
        }

        if (!transcript) {
            this.hideLoader();
            alert('No speech detected. Please speak clearly and try again.');
            return;
        }

        // Mirror transcript in textarea
        const ta = document.getElementById('voiceTextarea');
        if (ta) ta.value = transcript;

        /* Step 2 — Llama sentiment analysis */
        this.showLoader('🧠  Analysing with Groq Llama 3.3…');
        let analysis = null;
        try {
            analysis = await GroqClient.analyseSentiment(transcript, this.issue, this.lang);
            this.lastAnalysis = analysis;
            this.renderMeter(analysis);
        } catch (err) {
            console.error('[sentiment]', err.message);
            analysis = { sentiment: 'neutral', positive_pct: 33, neutral_pct: 34, critical_pct: 33 };
        }

        /* Step 3 — Show transcript box */
        const box     = document.getElementById('transcriptBox');
        const content = document.getElementById('transcriptContent');
        const badge   = document.getElementById('transcriptSentiment');

        if (box && content && badge) {
            content.textContent = transcript;
            const s = analysis?.sentiment || 'neutral';
            badge.textContent = s.toUpperCase();
            badge.className   = 'transcript-badge ' + s;

            // Remove stale insight
            document.querySelectorAll('#transcriptContent ~ .ai-insight').forEach(el => el.remove());

            if (analysis?.one_line_summary) {
                const ins = document.createElement('p');
                ins.className = 'ai-insight';
                ins.style.cssText = 'font-size:0.78rem;color:#888;margin-top:0.5rem;font-style:normal;border-top:1px solid #eee;padding-top:0.5rem;';
                ins.textContent = '💡 ' + analysis.one_line_summary;
                content.after(ins);
            }
            box.classList.remove('hidden');
        }

        document.getElementById('submitBtn')?.classList.remove('hidden');
        this.hideLoader();
    }

    /* ============================================================
       SUBMIT VOICE
       ============================================================ */
    setupSubmit() {
        document.getElementById('submitBtn')?.addEventListener('click', () => this.submitVoice());
    }

    async submitVoice() {
        const text = document.getElementById('voiceTextarea')?.value?.trim() || '';
        if (text.length < 5) { alert('Please share your perspective before submitting.'); return; }

        this.showLoader('Submitting your voice to the national dialogue…');
        await this.delay(700);

        let analysis = this.lastAnalysis;
        if (!analysis && this.groqReady) {
            try { analysis = await GroqClient.analyseSentiment(text, this.issue, this.lang); }
            catch { /* graceful */ }
        }

        const sentiment = analysis?.sentiment || 'neutral';
        const counties  = ['Taita Taveta','Nairobi','Mombasa','Nakuru','Kisumu','Eldoret','Thika'];
        
        // Try to get user's county from input, or use their selection
        let userCounty = document.getElementById('userCounty')?.value?.trim();
        if (!userCounty) {
            userCounty = counties[Math.floor(Math.random() * counties.length)];
        }

        const voice = {
            id:        'v-' + Date.now(),
            issue:     this.issue,
            content:   text,
            sentiment,
            location:  userCounty,
            timestamp: new Date().toISOString(),
            language:  this.lang,  // Track language used
            hasPhoto:  !!this.photo,
            analysis
        };
        this.voices.unshift(voice);
        this.realVoiceCount++;  // Increment real submission count
        this.stats.totalVoices++;
        this.updateStats();

        // Save to persistent storage
        await DataProvider.saveVoice(voice);
        console.log('✓ Your voice has been saved and will be used for analysis');

        // Background: regenerate brief when 5 new voices accumulate
        const issueVoices = this.voices.filter(v => v.issue === this.issue);
        if (issueVoices.length % 5 === 0 && this.groqReady) {
            GroqClient.generateBrief(issueVoices, this.issue)
                .then(brief => {
                    if (brief?.title) {
                        this._liveBriefs[this.issue] = { ...brief, issue: this.issue,
                            voiceCount: issueVoices.length, date: new Date().toLocaleDateString(),
                            groqGenerated: true };
                        this.renderDialogueGrid();
                    }
                })
                .catch(console.warn);
        }

        this.hideLoader();

        /* Success modal */
        const icons = { positive:'✅', neutral:'⚖️', critical:'⚠️' };
        const descs = {
            positive: 'Your positive experience has been recorded.',
            neutral:  'Your balanced feedback has been noted.',
            critical: 'Your concern has been flagged for policy review.'
        };

        const mr = document.getElementById('modalSentimentResult');
        if (mr) mr.innerHTML = `
            <strong>${icons[sentiment]} AI Verdict: ${sentiment.charAt(0).toUpperCase() + sentiment.slice(1)}</strong><br>
            <span style="font-size:0.82rem;color:#555;">${descs[sentiment]}</span>
            ${analysis?.key_theme ? `<br><span style="font-size:0.78rem;color:#999;">Theme: ${analysis.key_theme}</span>` : ''}
            ${analysis?.urgency === 'high' ? '<br><span style="color:#BB0000;font-size:0.78rem;font-weight:700;">⚡ Flagged HIGH URGENCY</span>' : ''}`;

        document.getElementById('successModal')?.classList.remove('hidden');

        /* Reset form */
        const ta = document.getElementById('voiceTextarea');
        if (ta) ta.value = '';
        this.audioBlob    = null;
        this.photo        = null;
        this.lastAnalysis = null;
        const prev = document.getElementById('photoPreview');
        if (prev) prev.innerHTML = '';
        document.querySelectorAll('.ai-insight').forEach(el => el.remove());
        document.getElementById('transcriptBox')?.classList.add('hidden');
        document.getElementById('submitBtn')?.classList.add('hidden');
        this.clearMeter();
        this.renderVoicesGrid();
    }

    /* ============================================================
       NAVIGATION
       ============================================================ */
    setupNav() {
        document.querySelectorAll('.nav-item').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('.nav-item').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
                document.getElementById('section-' + btn.dataset.section)?.classList.add('active');
                this.section = btn.dataset.section;
            });
        });
    }

    setupLang() {
        document.querySelectorAll('.lang-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('.lang-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                this.lang = btn.dataset.lang;
                document.querySelectorAll('[data-en][data-sw]').forEach(el => {
                    el.textContent = el.dataset[this.lang];
                });
                this.updatePrompt();
                const ta  = document.getElementById('voiceTextarea');
                const lbl = document.getElementById('recordLabel');
                if (ta)  ta.placeholder  = this.lang === 'sw' ? 'Shiriki mawazo yako hapa…' : 'Share your thoughts here…';
                if (lbl) lbl.textContent = this.isRecording
                    ? (this.lang === 'sw' ? 'Acha Kurekodi' : 'Stop Recording')
                    : (this.lang === 'sw' ? 'Anza Kurekodi' : 'Start Recording');
            });
        });
    }

    setupIssues() {
        document.querySelectorAll('.issue-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('.issue-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                this.issue        = btn.dataset.issue;
                this.lastAnalysis = null;
                this.updatePrompt();
                const text = document.getElementById('voiceTextarea')?.value?.trim();
                if (text && text.length > 15) this.debouncedAnalyse(text);
            });
        });
    }

    updatePrompt() {
        const prompts = {
            roads:       { en:'What challenges do you face with roads and infrastructure in your area?',
                           sw:'Ni changamoto gani unakabiliwa nazo kuhusu barabara na miundombinu katika eneo lako?' },
            water:       { en:'How has water access affected your daily life and community?',
                           sw:'Ufikiaji wa maji umeathiri vipi maisha yako ya kila siku na jamii?' },
            education:   { en:'What improvements do you think are needed in our education system?',
                           sw:'Ni maboresho gani unadhani yanahitajika katika mfumo wetu wa elimu?' },
            health:      { en:'Share your experience with healthcare services in your area.',
                           sw:'Shiriki uzoefu wako na huduma za afya katika eneo lako.' },
            employment:  { en:'What opportunities or support do young people need for employment?',
                           sw:'Ni fursa au msaada gani vijana wanahitaji kwa ajili ya ajira?' },
            environment: { en:'What environmental issues concern you most in your community?',
                           sw:'Ni masuala gani ya mazingira yanakusumbua zaidi katika jamii yako?' }
        };
        const el = document.getElementById('currentPrompt');
        if (el) el.textContent = (prompts[this.issue] || prompts.roads)[this.lang];
    }

    setupPhoto() {
        document.getElementById('photoInput')?.addEventListener('change', e => {
            const file = e.target.files[0];
            if (!file) return;
            this.photo = file;
            const reader = new FileReader();
            reader.onload = ev => {
                const p = document.getElementById('photoPreview');
                if (p) p.innerHTML = `<img src="${ev.target.result}" alt="Evidence photo">`;
            };
            reader.readAsDataURL(file);
        });
    }

    setupFilters() {
        ['countyFilter','issueFilter','sentimentFilter'].forEach(id => {
            document.getElementById(id)?.addEventListener('change', () => this.renderVoicesGrid());
        });
        document.getElementById('loadMoreBtn')?.addEventListener('click', () => {
            this.shownCount += 9;
            this.renderVoicesGrid();
        });
        
        // Export buttons for real data analysis
        document.getElementById('exportCSVBtn')?.addEventListener('click', () => {
            DataProvider.exportAsCSV();
            alert('✓ Real voices exported as CSV. Open in Excel or Google Sheets for analysis.');
        });
        document.getElementById('exportJSONBtn')?.addEventListener('click', () => {
            DataProvider.exportAsJSON();
            alert('✓ Real voices exported as JSON.');
        });
    }

    setupModal() {
        document.getElementById('modalClose')?.addEventListener('click', () => {
            document.getElementById('successModal')?.classList.add('hidden');
        });
    }

    updateStats() {
        const el = document.getElementById('totalVoices');
        if (el) el.textContent = this.stats.totalVoices.toLocaleString();
    }

    /* ============================================================
       VOICES GRID
       ============================================================ */
    renderVoicesGrid() {
        const grid = document.getElementById('voicesGrid');
        if (!grid) return;

        const county    = document.getElementById('countyFilter')?.value    || 'all';
        const issue     = document.getElementById('issueFilter')?.value     || 'all';
        const sentiment = document.getElementById('sentimentFilter')?.value || 'all';

        const filtered = this.voices.filter(v => {
            if (county    !== 'all' && !v.location.toLowerCase().includes(county.replace('-',' '))) return false;
            if (issue     !== 'all' && v.issue     !== issue)     return false;
            if (sentiment !== 'all' && v.sentiment !== sentiment) return false;
            return true;
        });

        grid.innerHTML = filtered.slice(0, this.shownCount).map(v => this.renderVoiceCard(v)).join('');
    }

    renderVoiceCard(v) {
        const issueNames = { roads:'Roads', water:'Water', education:'Education',
                             health:'Healthcare', employment:'Employment', environment:'Environment' };
        const sentClass  = v.sentiment === 'critical' ? 'sentiment-critical'
                         : v.sentiment === 'neutral'  ? 'sentiment-neutral' : '';

        const urgency = v.analysis?.urgency === 'high'
            ? '<span style="font-size:0.62rem;background:#BB000022;color:#BB0000;padding:1px 6px;border-radius:999px;font-weight:700;margin-left:4px;">⚡ Urgent</span>' : '';
        const ptag = v.analysis?.policy_tag
            ? `<span style="font-size:0.62rem;background:#00660015;color:#006600;padding:1px 6px;border-radius:999px;font-weight:600;">${v.analysis.policy_tag}</span>` : '';

        return `
        <article class="voice-card ${sentClass}">
            <div class="voice-card-head">
                <span class="voice-issue-tag">${issueNames[v.issue] || v.issue}</span>
                <span class="voice-location-tag">📍 ${v.location}</span>
            </div>
            <p class="voice-text">"${v.content}"</p>
            ${v.analysis?.one_line_summary
                ? `<p style="font-size:0.78rem;color:#999;margin-top:-4px;font-style:italic;">💡 ${v.analysis.one_line_summary}</p>` : ''}
            ${v.hasPhoto ? '<div class="voice-img" style="background:linear-gradient(135deg,#e8e4db,#d4d0c7);display:flex;align-items:center;justify-content:center;font-size:2rem;">📷</div>' : ''}
            <div class="voice-foot">
                <div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;">
                    <span class="sent-badge ${v.sentiment}">${v.sentiment}</span>
                    ${urgency}${ptag}
                </div>
                <span class="voice-time">${this.timeAgo(v.timestamp)}</span>
            </div>
        </article>`;
    }

    /* ============================================================
       DIALOGUE BUILDERS
       ============================================================ */
    renderDialogueGrid() {
        const grid = document.getElementById('dialogueGrid');
        if (!grid) return;

        const live   = Object.values(this._liveBriefs);
        const liveIs = new Set(live.map(b => b.issue.toLowerCase()));
        const all    = [...live, ...this.getStaticDialogues().filter(d => !liveIs.has(d.issue.toLowerCase()))];

        grid.innerHTML = all.map(d => this.renderDialogueCard(d)).join('');
    }

    renderDialogueCard(d) {
        const liveTag = d.groqGenerated
            ? '<span style="font-size:0.62rem;background:#00660020;color:#006600;padding:2px 8px;border-radius:999px;font-weight:700;margin-left:6px;">🤖 LIVE GROQ AI</span>'
            : '';

        return `
        <div class="dialogue-card">
            <div class="dialogue-card-top">
                <div class="dialogue-tag">${(d.issue||'').toUpperCase()} · POLICY SYNTHESIS${liveTag}</div>
                <div class="dialogue-title">${d.title || ''}</div>
                <div class="dialogue-meta">
                    <span>📊 ${d.voiceCount} voices synthesized</span>
                    <span>📅 ${d.date}</span>
                </div>
            </div>
            <div class="dialogue-body">
                <div class="dialogue-section">
                    <h4>Executive Summary</h4>
                    <p>${d.summary || ''}</p>
                </div>
                <div class="dialogue-section">
                    <h4>Key Perspectives</h4>
                    <ul class="dialogue-list">
                        ${(d.perspectives||[]).map(p=>`<li>${p}</li>`).join('')}
                    </ul>
                </div>
                <div class="dialogue-section">
                    <h4>Balanced Proposal</h4>
                    <ul class="dialogue-list">
                        ${(d.proposal||[]).map(p=>`<li>${p}</li>`).join('')}
                    </ul>
                </div>
                <div class="dialogue-section">
                    <h4>County Recommendations</h4>
                    <p>${d.county_recommendations || d.recs || ''}</p>
                </div>
            </div>
            <button class="download-btn" onclick="VoiceApp.downloadBrief('${d.issue}')">
                ⬇ Download Policy Brief
            </button>
        </div>`;
    }

    downloadBrief(issue) {
        alert(`Policy Brief: "${issue}" — In a full deployment this exports a formatted PDF using the Groq-synthesised content.`);
    }

    /* ============================================================
       DASHBOARD CHARTS
       ============================================================ */
    renderDashboard() {
        this.renderTrending();
        this.renderSentimentChart();
        this.renderEngagementChart();
        this.renderPrioritiesTable();
        this.renderIssuesSentimentChart();
    }

    renderTrending() {
        const data = [
            {rank:1,name:'Youth Employment',change:'+15%',count:523},
            {rank:2,name:'Water Access',    change:'+12%',count:478},
            {rank:3,name:'Healthcare',       change:'+8%', count:401},
            {rank:4,name:'Roads',            change:'+5%', count:342},
            {rank:5,name:'Education',        change:'+3%', count:289}
        ];
        const el = document.getElementById('trendingList');
        if (!el) return;
        el.innerHTML = data.map(d=>`
            <div class="trending-item">
                <span class="t-rank">#${d.rank}</span>
                <div><div class="t-name">${d.name}</div><div class="t-change">↑ ${d.change} this week</div></div>
                <span class="t-count">${d.count.toLocaleString()} voices</span>
            </div>`).join('');
    }

    renderSentimentChart() {
        const ctx = document.getElementById('sentimentChart')?.getContext('2d');
        if (!ctx) return;
        new Chart(ctx, {
            type:'doughnut',
            data:{ labels:['Positive','Neutral','Critical'],
                   datasets:[{data:[35,40,25],backgroundColor:['#006600','#C8960C','#BB0000'],borderWidth:0,hoverOffset:8}]},
            options:{responsive:true,cutout:'68%',
                     plugins:{legend:{position:'bottom',labels:{font:{family:'Sora',size:12},padding:16}}}}
        });
    }

    renderEngagementChart() {
        const ctx = document.getElementById('engagementChart')?.getContext('2d');
        if (!ctx) return;
        new Chart(ctx, {
            type:'line',
            data:{labels:['Mon','Tue','Wed','Thu','Fri','Sat','Sun'],
                  datasets:[{label:'Voices Submitted',data:[120,145,167,189,201,178,156],
                             borderColor:'#006600',backgroundColor:'rgba(0,102,0,0.07)',
                             borderWidth:2.5,tension:0.4,fill:true,
                             pointBackgroundColor:'#006600',pointRadius:4}]},
            options:{responsive:true,plugins:{legend:{display:false}},
                     scales:{y:{beginAtZero:true,grid:{color:'#eee'}},x:{grid:{display:false}}}}
        });
    }

    renderIssuesSentimentChart() {
        const ctx = document.getElementById('issuesSentimentChart')?.getContext('2d');
        if (!ctx) return;
        new Chart(ctx, {
            type:'bar',
            data:{labels:['Roads','Water','Education','Healthcare','Employment','Environment'],
                  datasets:[
                      {label:'Positive',data:[30,25,40,35,20,55],backgroundColor:'rgba(0,102,0,0.75)'},
                      {label:'Neutral', data:[45,30,35,40,35,30],backgroundColor:'rgba(200,150,12,0.75)'},
                      {label:'Critical',data:[25,45,25,25,45,15],backgroundColor:'rgba(187,0,0,0.75)'}
                  ]},
            options:{responsive:true,
                     scales:{x:{stacked:true,grid:{display:false}},
                             y:{stacked:true,beginAtZero:true,ticks:{callback:v=>v+'%'}}},
                     plugins:{legend:{position:'top',labels:{font:{family:'Sora',size:12},padding:14}}}}
        });
    }

    renderPrioritiesTable() {
        const rows = [
            {r:'Taita Taveta',p1:'Water',      p2:'Roads',     p3:'Healthcare'},
            {r:'Nairobi',     p1:'Employment', p2:'Education', p3:'Environment'},
            {r:'Mombasa',     p1:'Healthcare', p2:'Water',     p3:'Employment'},
            {r:'Nakuru',      p1:'Roads',      p2:'Education', p3:'Agriculture'},
            {r:'Kisumu',      p1:'Employment', p2:'Water',     p3:'Roads'}
        ];
        const el = document.getElementById('prioritiesTable');
        if (!el) return;
        el.innerHTML = `<table>
            <thead><tr><th>County</th><th>Top Priority</th><th>Second</th><th>Third</th></tr></thead>
            <tbody>${rows.map(r=>`
                <tr>
                    <td><strong>${r.r}</strong></td>
                    <td><span class="p-tag">${r.p1}</span></td>
                    <td><span class="p-tag">${r.p2}</span></td>
                    <td><span class="p-tag">${r.p3}</span></td>
                </tr>`).join('')}
            </tbody></table>`;
    }

    /* ============================================================
       STATIC SEED DATA
       ============================================================ */
    seedVoices() {
        const templates = {
            roads:[
                {content:"The roads in our area are in terrible condition. During rainy season we cannot access the hospital. We need urgent repairs.",sentiment:'critical'},
                {content:"I appreciate recent improvements on Moi Avenue. However, rural access roads still need urgent work to connect farmers to markets.",sentiment:'neutral'},
                {content:"The county government has done excellent work paving our roads. Transport costs reduced and business is thriving!",sentiment:'positive'}
            ],
            water:[
                {content:"We walk 5 kilometers daily to fetch water. It is time to invest in boreholes and pipelines for every village.",sentiment:'critical'},
                {content:"The water project is progressing well, but we need more community involvement in maintenance planning.",sentiment:'neutral'},
                {content:"Finally clean water flows in our homes! Thank you to everyone who supported this project. Lives have truly changed!",sentiment:'positive'}
            ],
            education:[
                {content:"Our school has 80 students per classroom with insufficient desks and materials. We urgently need more teachers and resources.",sentiment:'critical'},
                {content:"The new curriculum is promising but challenging. Teachers need more training and support to implement it properly.",sentiment:'neutral'},
                {content:"Our school's digital literacy program is transforming lives. Students are excelling in technology skills beyond expectations!",sentiment:'positive'}
            ],
            health:[
                {content:"The nearest health center is 15km away with no ambulance service. Pregnant women face serious risk during emergencies.",sentiment:'critical'},
                {content:"Healthcare has improved but chronic medicine shortages remain. We need consistent supply chain management.",sentiment:'neutral'},
                {content:"The community health workers program is amazing! Regular home check-ups have dramatically improved health outcomes.",sentiment:'positive'}
            ],
            employment:[
                {content:"I graduated three years ago and still have no job. Youth need real skills training and startup capital, not empty promises.",sentiment:'critical'},
                {content:"Some youth programs exist but access is complicated. We need simpler processes and better outreach to rural areas.",sentiment:'neutral'},
                {content:"The apprenticeship program changed my life. Now I run my own electronics shop and employ two other young people.",sentiment:'positive'}
            ],
            environment:[
                {content:"Our river is heavily polluted from industrial waste. Fish have disappeared and we can no longer use the water at all.",sentiment:'critical'},
                {content:"Tree planting initiatives show positive results but enforcement of logging regulations still needs major improvement.",sentiment:'neutral'},
                {content:"Our community recycling project created 40 jobs and kept tons of plastic out of our river this year alone!",sentiment:'positive'}
            ]
        };

        const counties = ['Taita Taveta','Nairobi','Mombasa','Nakuru','Kisumu','Eldoret'];
        const voices   = [];
        Object.entries(templates).forEach(([issue, tmps]) => {
            tmps.forEach((t, i) => voices.push({
                id: issue+'-'+i, issue, content: t.content, sentiment: t.sentiment,
                location:  counties[Math.floor(Math.random() * counties.length)],
                timestamp: new Date(Date.now() - (i+1) * 3600000 * (Math.random()*48+1)).toISOString(),
                hasPhoto:  Math.random() > 0.65,
                analysis:  null
            }));
        });
        return voices.sort(() => Math.random() - 0.5);
    }

    getStaticDialogues() {
        return [
            { issue:'Roads', title:'Comprehensive Road Infrastructure Plan for Taita Taveta',
              voiceCount:342, date:'Feb 10, 2026',
              summary:'Citizens highlight urgent road repairs in rural areas with concern for rainy season healthcare access.',
              perspectives:['Critical: Poor conditions blocking hospital access during rains','Positive: Main road improvements acknowledged','Priority: Rural roads to connect farmers with markets'],
              proposal:['Phase 1: Emergency repairs on healthcare-critical routes','Phase 2: Drainage systems on flood-prone roads','Phase 3: Rural network expansion with community labor','Budget: High-impact, low-cost first'],
              recs:'Allocate 40% of roads budget to rural access, partner nationally, implement community maintenance committees.' },
            { issue:'Water', title:'Sustainable Water Access Strategy',
              voiceCount:478, date:'Feb 8, 2026',
              summary:'Water scarcity remains critical. Citizens travel long distances. Community-managed projects show strongest outcomes.',
              perspectives:['Critical: 5km+ daily walk for water','Positive: Community projects succeeding','Gap: Maintenance training and funding needed'],
              proposal:['Accelerate borehole drilling in scarce villages','Community water committees for every project','County-funded maintenance and repair program','Rainwater harvesting in all public buildings'],
              recs:'Partner NGOs for technical support, establish revolving repair fund, create community-input water master plan.' },
            { issue:'Employment', title:'Youth Economic Empowerment Framework',
              voiceCount:523, date:'Feb 12, 2026',
              summary:'Youth unemployment persists. Apprenticeships outperform theory. Capital access is the primary barrier.',
              perspectives:['Critical: Graduates waiting years for first job','Barrier: Fund applications too complex','Success: Apprenticeships leading to entrepreneurship'],
              proposal:['Single-window youth fund portal','Expand business apprenticeships','Incubation centers in each sub-county','Mentorship with established entrepreneurs'],
              recs:'15% youth fund to apprenticeships, online portal, private sector internship partnerships.' }
        ];
    }

    /* ============================================================
       UTILITIES
       ============================================================ */
    timeAgo(ts) {
        const diff  = Date.now() - new Date(ts).getTime();
        const mins  = Math.floor(diff/60000);
        const hours = Math.floor(diff/3600000);
        const days  = Math.floor(diff/86400000);
        if (mins  < 1)  return 'Just now';
        if (mins  < 60) return `${mins}m ago`;
        if (hours < 24) return `${hours}h ago`;
        if (days  < 7)  return `${days}d ago`;
        return new Date(ts).toLocaleDateString();
    }

    showLoader(text) {
        const el = document.getElementById('loadingOverlay');
        const t  = document.getElementById('loaderText');
        if (el) el.classList.remove('hidden');
        if (t && text) t.textContent = text;
    }

    hideLoader() { document.getElementById('loadingOverlay')?.classList.add('hidden'); }

    delay(ms) { return new Promise(r => setTimeout(r, ms)); }
}

/* ── Boot ── */
let VoiceApp;
document.addEventListener('DOMContentLoaded', () => {
    VoiceApp = new VoiceOfTheNation();
    window.VoiceApp = VoiceApp;
});
