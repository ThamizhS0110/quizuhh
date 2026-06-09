(function() {
  // Prevent duplicate execution
  if (window.__aiQuizSolverLoaded) return;
  window.__aiQuizSolverLoaded = true;

  // Configuration (syncs with storage)
  let config = {
    autoClick: true,
    highlightAnswer: true,
    showExplanation: true
  };

  // State management
  let activeQuestion = null; // { questionText, options: [{text, element}] }
  let selectionMode = false;
  let isDragging = false;
  let dragStartX, dragStartY;

  // Global UI references
  let rootContainer, shadowRoot;
  let fab, panel, closeBtn, btnScan, btnSelect, btnCancel, btnReset, btnReClick;
  let stateReady, stateLoading, stateResult;
  let loadingTitle, loadingDesc, resQuestion, resAnswer, resExplanation, resExpSection;

  // Safe retrying initialization logic to ensure body & head are fully loaded
  function init() {
    if (!document.body || !document.head) {
      setTimeout(init, 50);
      return;
    }

    try {
      // 1. Inject global CSS for highlighting elements in the webpage's DOM
      const styleEl = document.createElement('style');
      styleEl.id = 'ai-quiz-solver-global-styles';
      styleEl.textContent = `
        .ai-solved-highlight {
          outline: 3px solid #10b981 !important;
          outline-offset: 2px !important;
          box-shadow: 0 0 15px rgba(16, 185, 129, 0.6) !important;
          border-radius: 6px !important;
          transition: all 0.3s ease !important;
          background-color: rgba(16, 185, 129, 0.08) !important;
          animation: ai-pulse-green 2s infinite !important;
        }
        
        .ai-selector-hover {
          outline: 2px dashed #a855f7 !important;
          outline-offset: 1px !important;
          background-color: rgba(168, 85, 247, 0.05) !important;
          cursor: crosshair !important;
        }
        
        @keyframes ai-pulse-green {
          0% { box-shadow: 0 0 10px rgba(16, 185, 129, 0.4); }
          50% { box-shadow: 0 0 20px rgba(16, 185, 129, 0.8); }
          100% { box-shadow: 0 0 10px rgba(16, 185, 129, 0.4); }
        }
      `;
      document.head.appendChild(styleEl);

      // 2. Create Root element for Shadow DOM
      rootContainer = document.createElement('div');
      rootContainer.id = 'ai-quiz-solver-root';
      document.body.appendChild(rootContainer);

      shadowRoot = rootContainer.attachShadow({ mode: 'open' });

      // 3. Embedded CSS inside Shadow DOM to bypass CSP restrictions and ensure instant styling
      const styleElShadow = document.createElement('style');
      styleElShadow.textContent = `
        @import url('https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700&display=swap');

        :host {
          --primary-gradient: linear-gradient(135deg, #a855f7 0%, #3b82f6 100%);
          --bg-dark: rgba(10, 10, 18, 0.96);
          --panel-bg: rgba(18, 18, 32, 0.85);
          --border-color: rgba(255, 255, 255, 0.08);
          --accent-color: #a855f7;
          --accent-glow: rgba(168, 85, 247, 0.4);
          --success-color: #10b981;
          --success-glow: rgba(16, 185, 129, 0.3);
          --text-primary: #f3f4f6;
          --text-secondary: #9ca3af;
          --text-dim: #6b7280;
          --font-sans: 'Outfit', sans-serif;
          
          position: fixed;
          z-index: 999999;
          font-family: var(--font-sans);
          color: var(--text-primary);
          pointer-events: none;
        }

        /* Floating Action Button (FAB) - Square on Top Right */
        .fab {
          position: fixed;
          top: 20px;
          right: 20px;
          width: 44px;
          height: 44px;
          border-radius: 10px;
          background: var(--primary-gradient);
          box-shadow: 0 4px 20px rgba(168, 85, 247, 0.4);
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: grab;
          pointer-events: auto;
          transition: transform 0.2s, box-shadow 0.2s;
          user-select: none;
          border: 1px solid rgba(255, 255, 255, 0.2);
        }

        .fab:hover {
          transform: scale(1.08);
          box-shadow: 0 6px 24px rgba(168, 85, 247, 0.6);
        }

        .fab:active {
          cursor: grabbing;
          transform: scale(0.95);
        }

        .fab-img {
          width: 24px;
          height: 24px;
          pointer-events: none;
          filter: drop-shadow(0px 2px 4px rgba(0, 0, 0, 0.3));
        }

        .fab-badge {
          position: absolute;
          top: -2px;
          right: -2px;
          background: var(--success-color);
          width: 10px;
          height: 10px;
          border-radius: 50%;
          border: 1.5px solid #0a0a12;
          box-shadow: 0 0 8px var(--success-glow);
        }

        /* Main Panel Card */
        .panel {
          position: fixed;
          top: 74px;
          right: 20px;
          width: 330px;
          max-height: 480px;
          background: var(--bg-dark);
          backdrop-filter: blur(16px);
          -webkit-backdrop-filter: blur(16px);
          border: 1px solid var(--border-color);
          border-radius: 18px;
          box-shadow: 0 10px 40px rgba(0, 0, 0, 0.5);
          display: flex;
          flex-direction: column;
          overflow: hidden;
          pointer-events: auto;
          transform: translateY(20px) scale(0.95);
          opacity: 0;
          transition: all 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.1);
          visibility: hidden;
        }

        .panel.open {
          transform: translateY(0) scale(1);
          opacity: 1;
          visibility: visible;
        }

        /* Header */
        .header {
          padding: 14px 16px;
          border-bottom: 1px solid var(--border-color);
          display: flex;
          align-items: center;
          justify-content: space-between;
          background: rgba(255, 255, 255, 0.02);
        }

        .header-title-group {
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .header-title {
          font-size: 14px;
          font-weight: 700;
          letter-spacing: -0.2px;
        }

        .gradient-text {
          background: var(--primary-gradient);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
          background-clip: text;
        }

        .close-btn {
          background: transparent;
          border: none;
          color: var(--text-secondary);
          cursor: pointer;
          font-size: 16px;
          padding: 4px;
          border-radius: 6px;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: background 0.2s, color 0.2s;
        }

        .close-btn:hover {
          background: rgba(255, 255, 255, 0.08);
          color: var(--text-primary);
        }

        /* Content Body */
        .body {
          padding: 16px;
          overflow-y: auto;
          flex: 1;
          display: flex;
          flex-direction: column;
          gap: 12px;
        }

        /* State Screens */
        .state-container {
          display: flex;
          flex-direction: column;
          gap: 12px;
          align-items: center;
          text-align: center;
          padding: 10px 0;
        }

        .state-title {
          font-size: 13px;
          font-weight: 600;
          margin-top: 4px;
        }

        .state-desc {
          font-size: 11px;
          color: var(--text-secondary);
          line-height: 1.4;
          margin-bottom: 8px;
        }

        /* Spinner */
        .spinner {
          width: 40px;
          height: 40px;
          border: 3px solid rgba(168, 85, 247, 0.1);
          border-top-color: var(--accent-color);
          border-radius: 50%;
          animation: spin 1s infinite linear;
        }

        @keyframes spin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }

        /* Buttons */
        .btn {
          width: 100%;
          padding: 10px 14px;
          border-radius: 10px;
          font-family: var(--font-sans);
          font-size: 12.5px;
          font-weight: 600;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          transition: all 0.2s ease;
        }

        .btn-primary {
          background: var(--primary-gradient);
          color: white;
          border: none;
          box-shadow: 0 4px 12px rgba(168, 85, 247, 0.2);
        }

        .btn-primary:hover {
          box-shadow: 0 6px 16px rgba(168, 85, 247, 0.35);
          transform: translateY(-1px);
        }

        .btn-secondary {
          background: rgba(255, 255, 255, 0.05);
          color: var(--text-primary);
          border: 1px solid var(--border-color);
        }

        .btn-secondary:hover {
          background: rgba(255, 255, 255, 0.08);
          border-color: rgba(255, 255, 255, 0.15);
        }

        .btn-disabled {
          opacity: 0.5;
          pointer-events: none;
        }

        /* Result Card */
        .result-card {
          display: flex;
          flex-direction: column;
          gap: 10px;
          animation: slideUp 0.3s ease-out;
        }

        .detected-q {
          background: rgba(255, 255, 255, 0.03);
          border-left: 3px solid var(--accent-color);
          padding: 10px;
          border-radius: 0 8px 8px 0;
          font-size: 11.5px;
          color: var(--text-primary);
          line-height: 1.4;
          font-style: italic;
        }

        .answer-header {
          font-size: 12px;
          font-weight: 600;
          color: var(--success-color);
          display: flex;
          align-items: center;
          gap: 6px;
          margin-top: 4px;
        }

        .answer-text {
          font-size: 13px;
          font-weight: 500;
          background: rgba(16, 185, 129, 0.08);
          border: 1px solid rgba(16, 185, 129, 0.2);
          padding: 8px 12px;
          border-radius: 8px;
          color: #fff;
          line-height: 1.4;
        }

        .explanation-section {
          display: flex;
          flex-direction: column;
          gap: 4px;
        }

        .explanation-title {
          font-size: 11px;
          color: var(--text-secondary);
          font-weight: 600;
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }

        .explanation-text {
          font-size: 11.5px;
          color: var(--text-secondary);
          line-height: 1.4;
        }

        /* Error message styling */
        .error-box {
          background: rgba(239, 68, 68, 0.08);
          border: 1px solid rgba(239, 68, 68, 0.2);
          padding: 10px 12px;
          border-radius: 8px;
          color: #fca5a5;
          font-size: 11.5px;
          line-height: 1.4;
          text-align: left;
        }

        @keyframes slideUp {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }

        @keyframes bounce {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-6px); }
        }
      `;
      shadowRoot.appendChild(styleElShadow);

      // 4. Widget Markup
      const widgetContainer = document.createElement('div');
      widgetContainer.innerHTML = `
        <!-- Floating Action Button -->
        <div id="ai-fab" class="fab">
          <img src="${chrome.runtime.getURL('icon.png')}" class="fab-img" alt="AI Solver">
          <div class="fab-badge"></div>
        </div>

        <!-- Main Control Panel -->
        <div id="ai-panel" class="panel">
          <div class="header">
            <div class="header-title-group">
              <span style="font-size: 16px;">🤖</span>
              <span class="header-title">Quiz <span class="gradient-text">Solver AI</span></span>
            </div>
            <button id="ai-close-btn" class="close-btn">&times;</button>
          </div>
          <div class="body">
            <!-- Default State -->
            <div id="state-ready" class="state-container">
              <span style="font-size: 32px; animation: bounce 2s infinite;">🎯</span>
              <div class="state-title">Ready to Solve</div>
              <div class="state-desc">I will scan the page, find multiple-choice questions, and answer them automatically.</div>
              <button id="btn-scan" class="btn btn-primary">⚡ Auto Scan & Solve</button>
              <button id="btn-select" class="btn btn-secondary">🔍 Select Specific Question</button>
            </div>

            <!-- Scanning State -->
            <div id="state-loading" class="state-container hidden">
              <div class="spinner"></div>
              <div class="state-title" id="loading-title">Scanning Webpage...</div>
              <div class="state-desc" id="loading-desc">AI is thinking, please wait...</div>
              <button id="btn-cancel" class="btn btn-secondary">Cancel</button>
            </div>

            <!-- Result State -->
            <div id="state-result" class="state-container hidden" style="align-items: stretch; text-align: left;">
              <div class="result-card">
                <div class="detected-q" id="res-question">"What is the capital of France?"</div>
                
                <div class="answer-header">
                  <span>✅</span> Correct Option:
                </div>
                <div class="answer-text" id="res-answer">Paris</div>
                
                <div class="explanation-section" id="res-exp-section">
                  <div class="explanation-title">Explanation</div>
                  <div class="explanation-text" id="res-explanation">Paris is the capital and most populous city of France, situated on the Seine River.</div>
                </div>

                <div style="display: flex; gap: 8px; margin-top: 10px;">
                  <button id="btn-reset" class="btn btn-secondary" style="flex: 1;">Solve Another</button>
                  <button id="btn-re-click" class="btn btn-primary" style="flex: 1; display: none;">Click Answer</button>
                </div>
              </div>
            </div>
          </div>
        </div>
      `;
      shadowRoot.appendChild(widgetContainer);

      // 5. References to UI elements
      fab = shadowRoot.getElementById('ai-fab');
      panel = shadowRoot.getElementById('ai-panel');
      closeBtn = shadowRoot.getElementById('ai-close-btn');
      btnScan = shadowRoot.getElementById('btn-scan');
      btnSelect = shadowRoot.getElementById('btn-select');
      btnCancel = shadowRoot.getElementById('btn-cancel');
      btnReset = shadowRoot.getElementById('btn-reset');
      btnReClick = shadowRoot.getElementById('btn-re-click');

      stateReady = shadowRoot.getElementById('state-ready');
      stateLoading = shadowRoot.getElementById('state-loading');
      stateResult = shadowRoot.getElementById('state-result');

      loadingTitle = shadowRoot.getElementById('loading-title');
      loadingDesc = shadowRoot.getElementById('loading-desc');
      resQuestion = shadowRoot.getElementById('res-question');
      resAnswer = shadowRoot.getElementById('res-answer');
      resExplanation = shadowRoot.getElementById('res-explanation');
      resExpSection = shadowRoot.getElementById('res-exp-section');

      // 6. Setup listeners & configuration
      setupEventListeners();
      updateConfig();

    } catch (e) {
      console.error("AI Quiz Solver initialization error:", e);
    }
  }

  let autoSolveStarted = false;

  function findNextButton() {
    // 1. Specific Moodle selectors
    const moodleNext = document.querySelector('.mod_quiz-next-nav, input[name="next"], input[value="Next page"], input[value="Finish attempt ..."]');
    if (moodleNext) return moodleNext;

    // 2. Search all buttons/inputs
    const inputs = Array.from(document.querySelectorAll('input[type="submit"], button, input[type="button"]'));
    for (const el of inputs) {
      const val = (el.value || el.innerText || "").trim().toLowerCase();
      if (val.includes("next page") || val.includes("next") || val === "finish attempt ...") {
        return el;
      }
    }
    
    // 3. Fallback: primary submit button in quiz container
    const primarySubmit = document.querySelector('.submitbtns input[type="submit"].btn-primary, #responseform input[type="submit"]');
    if (primarySubmit) return primarySubmit;

    return null;
  }

  function handleAutoSolveOnLoad() {
    if (autoSolveStarted) return;
    autoSolveStarted = true;

    // Wait a brief moment for page settling
    setTimeout(() => {
      // Ensure the panel is open so the user sees progress
      if (panel && !panel.classList.contains('open')) {
        panel.classList.add('open');
      }

      const quizData = scanQuizQuestion();
      if (quizData) {
        activeQuestion = quizData;
        solveQuestion(quizData.questionText, quizData.options);
      } else {
        // Stop loop if no question found
        if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
          chrome.storage.local.set({ autoSolveActive: false });
        }
      }
    }, 1500);
  }

  // Load configuration from local storage safely
  function updateConfig() {
    if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) return;
    try {
      chrome.storage.local.get(
        ['autoClick', 'highlightAnswer', 'showExplanation', 'autoSolveQuiz', 'autoSolveActive'],
        (items) => {
          if (chrome.runtime?.lastError) return;
          config.autoClick = items.autoClick !== false;
          config.highlightAnswer = items.highlightAnswer !== false;
          config.showExplanation = items.showExplanation !== false;
          config.autoSolveQuiz = items.autoSolveQuiz === true;
          config.autoSolveActive = items.autoSolveActive === true;

          if (config.autoSolveActive) {
            handleAutoSolveOnLoad();
          }
        }
      );
    } catch (e) {
      console.warn("Storage access failed:", e);
    }
  }

  // Listen for storage changes safely
  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((changes) => {
      if (changes.autoClick) config.autoClick = changes.autoClick.newValue;
      if (changes.highlightAnswer) config.highlightAnswer = changes.highlightAnswer.newValue;
      if (changes.showExplanation) config.showExplanation = changes.showExplanation.newValue;
      if (changes.autoSolveQuiz) config.autoSolveQuiz = changes.autoSolveQuiz.newValue;
      if (changes.autoSolveActive) {
        config.autoSolveActive = changes.autoSolveActive.newValue;
        if (config.autoSolveActive) {
          handleAutoSolveOnLoad();
        }
      }
    });
  }

  // Wire up event listeners
  function setupEventListeners() {
    // FAB Drag & Drop Functionality
    fab.addEventListener('mousedown', (e) => {
      isDragging = false;
      dragStartX = e.clientX - fab.offsetLeft;
      dragStartY = e.clientY - fab.offsetTop;
      document.addEventListener('mousemove', onDrag);
      document.addEventListener('mouseup', stopDrag);
    });

    // Toggles Panel
    fab.addEventListener('click', (e) => {
      if (isDragging) return; // Prevent panel opening when drag finished
      panel.classList.toggle('open');
    });

    closeBtn.addEventListener('click', () => {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.set({ autoSolveActive: false });
      }
      panel.classList.remove('open');
    });

    btnReset.addEventListener('click', () => {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.set({ autoSolveActive: false });
      }
      clearHighlights();
      switchState('ready');
    });

    btnCancel.addEventListener('click', () => {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.set({ autoSolveActive: false });
      }
      switchState('ready');
    });

    btnScan.addEventListener('click', () => {
      const quizData = scanQuizQuestion();
      if (quizData) {
        activeQuestion = quizData;
        if (config.autoSolveQuiz) {
          if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
            chrome.storage.local.set({ autoSolveActive: true }, () => {
              solveQuestion(quizData.questionText, quizData.options);
            });
          } else {
            solveQuestion(quizData.questionText, quizData.options);
          }
        } else {
          solveQuestion(quizData.questionText, quizData.options);
        }
      } else {
        // Show mini notice or auto-fallback to manual select
        loadingTitle.textContent = "No Question Found";
        loadingDesc.textContent = "Unable to auto-detect a quiz. Entering Manual Selection Mode...";
        switchState('loading');
        setTimeout(() => {
          switchState('ready');
          enableSelectionMode();
        }, 2000);
      }
    });

    btnSelect.addEventListener('click', () => {
      enableSelectionMode();
    });
  }

  function onDrag(e) {
    isDragging = true;
    let newX = e.clientX - dragStartX;
    let newY = e.clientY - dragStartY;

    // Boundaries
    const margin = 10;
    newX = Math.max(margin, Math.min(window.innerWidth - fab.offsetWidth - margin, newX));
    newY = Math.max(margin, Math.min(window.innerHeight - fab.offsetHeight - margin, newY));

    fab.style.left = `${newX}px`;
    fab.style.top = `${newY}px`;
    fab.style.bottom = 'auto';
    fab.style.right = 'auto';

    // Position panel relative to fab
    updatePanelPosition(newX, newY);
  }

  function stopDrag() {
    document.removeEventListener('mousemove', onDrag);
    document.removeEventListener('mouseup', stopDrag);
  }

  function updatePanelPosition(fX, fY) {
    // If FAB is in the upper half of screen, position panel below it, else above it
    if (fY < window.innerHeight / 2) {
      panel.style.bottom = 'auto';
      panel.style.top = `${fY + 54}px`;
    } else {
      panel.style.top = 'auto';
      panel.style.bottom = `${window.innerHeight - fY + 14}px`;
    }
    
    // Position panel horizontally relative to FAB
    if (fX < window.innerWidth / 2) {
      panel.style.right = 'auto';
      panel.style.left = `${fX}px`;
    } else {
      panel.style.left = 'auto';
      panel.style.right = `${window.innerWidth - fX - fab.offsetWidth}px`;
    }
  }

  // Switch Screen States
  function switchState(state) {
    stateReady.classList.add('hidden');
    stateLoading.classList.add('hidden');
    stateResult.classList.add('hidden');

    if (state === 'ready') {
      stateReady.classList.remove('hidden');
    } else if (state === 'loading') {
      stateLoading.classList.remove('hidden');
    } else if (state === 'result') {
      stateResult.classList.remove('hidden');
    }
  }

  // Clear Highlights on Webpage
  function clearHighlights() {
    document.querySelectorAll('.ai-solved-highlight').forEach(el => {
      el.classList.remove('ai-solved-highlight');
    });
  }

  // Smart Heuristic Parser for Webpage Quiz Questions
  function scanQuizQuestion() {
    // 1. Check Specialized Selectors (Google Forms, Canvas, Moodle, Quizizz, Kahoot)
    
    // Google Forms
    const googleFormQ = document.querySelector('.M2yBdb, .geS5ne, [role="listitem"] [role="heading"]');
    if (googleFormQ) {
      const parent = googleFormQ.closest('[role="listitem"]') || googleFormQ.parentElement;
      const optionElements = parent.querySelectorAll('.WwdY1d, .freebirdFormviewerComponentsQuestionRadioChoice, .appsMaterialWicetOneofchoiceRoadradio, label, [role="radio"]');
      if (optionElements.length >= 2) {
        return parseQuizData(googleFormQ, Array.from(optionElements));
      }
    }

    // Canvas LMS
    const canvasQ = document.querySelector('.question_text, .question_text_container');
    if (canvasQ) {
      const parent = canvasQ.closest('.question') || canvasQ.parentElement;
      const optionElements = parent.querySelectorAll('.answer, .answer_label, label');
      if (optionElements.length >= 2) {
        return parseQuizData(canvasQ, Array.from(optionElements));
      }
    }

    // Moodle
    const moodleQ = document.querySelector('.qtext, .questiontext');
    if (moodleQ) {
      const parent = moodleQ.closest('.que') || moodleQ.parentElement;
      const optionElements = parent.querySelectorAll('.answer div, label, input[type="radio"] + label, input[type="radio"] + div');
      if (optionElements.length >= 2) {
        return parseQuizData(moodleQ, Array.from(optionElements));
      }
    }

    // Generic HTML / Custom Platforms Heuristic Selector
    // Step A: Find all elements that look like options (radios, labels, common option classes)
    const possibleOptions = Array.from(document.querySelectorAll('input[type="radio"], input[type="checkbox"], label, li, [role="radio"], .option, .choice, .answer'));
    
    // Group options by their common parent elements
    const containerGroups = new Map();
    possibleOptions.forEach(el => {
      // Exclude hidden elements
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      
      let ancestor = el.parentElement;
      let depth = 0;
      while (ancestor && depth < 3) {
        if (!containerGroups.has(ancestor)) {
          containerGroups.set(ancestor, []);
        }
        containerGroups.get(ancestor).push(el);
        ancestor = ancestor.parentElement;
        depth++;
      }
    });

    let bestCandidate = null;
    let maxOptionsFound = 0;

    // Step B: For each parent container, look for preceding text (the question) and count unique options
    for (const [container, elements] of containerGroups.entries()) {
      if (elements.length < 2) continue;
      
      // Look for a question text preceding the option elements
      const firstOption = elements[0];
      let questionText = "";
      let questionEl = null;

      // 1. Search container's children that precede the first option
      const children = Array.from(container.querySelectorAll('h1, h2, h3, h4, h5, p, div, span'));
      for (const child of children) {
        // Child must be separate, visible, and precede the first option element
        if (child !== firstOption && !firstOption.contains(child) && (child.compareDocumentPosition(firstOption) & Node.DOCUMENT_POSITION_FOLLOWING)) {
          const text = child.innerText.trim();
          if (text.length > 10 && text.length < 350) {
            // Prefer text that ends with '?'
            if (!questionText || text.endsWith('?') || text.includes('?')) {
              questionText = text;
              questionEl = child;
            }
          }
        }
      }

      // 2. If no preceding child in the container, check the container's previous siblings
      if (!questionText) {
        let sibling = container.previousElementSibling;
        let sibDepth = 0;
        while (sibling && sibDepth < 2) {
          const text = sibling.innerText.trim();
          if (text.length > 10 && text.length < 350) {
            questionText = text;
            questionEl = sibling;
            break;
          }
          sibling = sibling.previousElementSibling;
          sibDepth++;
        }
      }

      // 3. Fallback: Check if the container has a header or title inside, or if its parent has one
      if (!questionText) {
        const parentQ = container.parentElement?.querySelector('h1, h2, h3, h4, p, div');
        if (parentQ && parentQ !== container) {
          const text = parentQ.innerText.trim();
          if (text.length > 10 && text.length < 350) {
            questionText = text;
            questionEl = parentQ;
          }
        }
      }

      if (questionText) {
        const parsed = parseQuizData(questionEl || container, elements);
        if (parsed.options.length >= 2 && parsed.options.length <= 10) {
          if (parsed.options.length > maxOptionsFound) {
            maxOptionsFound = parsed.options.length;
            bestCandidate = parsed;
          }
        }
      }
    }

    if (bestCandidate) {
      return bestCandidate;
    }

    // Fallback: Check for radio inputs directly
    const radioInputs = Array.from(document.querySelectorAll('input[type="radio"]'));
    if (radioInputs.length >= 2) {
      const groups = {};
      radioInputs.forEach(radio => {
        const key = radio.name || radio.parentElement.className || 'default';
        if (!groups[key]) groups[key] = [];
        groups[key].push(radio);
      });

      const firstGroup = Object.values(groups)[0];
      if (firstGroup && firstGroup.length >= 2) {
        const parent = firstGroup[0].closest('form') || firstGroup[0].parentElement.parentElement;
        const possibleQuestionEl = parent.querySelector('h1, h2, h3, h4, p, div');
        if (possibleQuestionEl) {
          return parseQuizData(possibleQuestionEl, firstGroup);
        }
      }
    }

    return null;

    return null;
  }

  function parseQuizData(qEl, optElements) {
    const questionText = qEl.innerText.trim();
    const uniqueOptionsMap = new Map();

    optElements.forEach(el => {
      let text = el.innerText.trim();
      let clickableTarget = el;

      // If element is just input, find corresponding label or parent text
      if (el.tagName === 'INPUT') {
        if (el.id) {
          const label = document.querySelector(`label[for="${el.id}"]`);
          if (label) {
            text = label.innerText.trim();
            clickableTarget = label;
          }
        }
        if (!text) {
          // Find closest parent label
          const parentLabel = el.closest('label');
          if (parentLabel) {
            text = parentLabel.innerText.trim();
            clickableTarget = parentLabel;
          } else {
            text = el.parentElement.innerText.trim();
            clickableTarget = el.parentElement;
          }
        }
      }

      // Cleanup choice text (remove multiple choice labels like A., B., C., 1., 2. etc.)
      const cleanedText = text.replace(/^[a-dA-D1-9]\s*[\.\:\-\)]\s*/, '').trim();

      if (cleanedText && !uniqueOptionsMap.has(cleanedText)) {
        uniqueOptionsMap.set(cleanedText, {
          rawText: text,
          text: cleanedText,
          element: clickableTarget
        });
      }
    });

    return {
      questionText,
      options: Array.from(uniqueOptionsMap.values())
    };
  }

  // Interactive Target Selector Mode
  let hoverTarget = null;

  function enableSelectionMode() {
    selectionMode = true;
    panel.classList.remove('open'); // Hide panel temporarily
    fab.style.opacity = '0.3';
    
    // Add backdrop or class triggers to page
    document.addEventListener('mouseover', onSelectorHover);
    document.addEventListener('mouseout', onSelectorOut);
    document.addEventListener('click', onSelectorClick, true);
  }

  function disableSelectionMode() {
    selectionMode = false;
    fab.style.opacity = '1';
    panel.classList.add('open');
    
    document.removeEventListener('mouseover', onSelectorHover);
    document.removeEventListener('mouseout', onSelectorOut);
    document.removeEventListener('click', onSelectorClick, true);

    if (hoverTarget) {
      hoverTarget.classList.remove('ai-selector-hover');
      hoverTarget = null;
    }
  }

  function onSelectorHover(e) {
    if (!selectionMode) return;
    
    // Don't select our own root widget elements
    if (rootContainer.contains(e.target)) return;

    if (hoverTarget) {
      hoverTarget.classList.remove('ai-selector-hover');
    }
    
    hoverTarget = e.target;
    hoverTarget.classList.add('ai-selector-hover');
  }

  function onSelectorOut(e) {
    if (hoverTarget === e.target) {
      e.target.classList.remove('ai-selector-hover');
      hoverTarget = null;
    }
  }

  function onSelectorClick(e) {
    if (!selectionMode) return;
    
    // Prevent default page behavior
    e.preventDefault();
    e.stopPropagation();

    const clickedEl = e.target;
    if (rootContainer.contains(clickedEl)) {
      disableSelectionMode();
      return;
    }

    // Treat clicked element as question container
    // Search within it or adjacent to it for inputs/labels
    let questionText = clickedEl.innerText.trim();
    let parent = clickedEl.parentElement;
    let optionElements = Array.from(parent.querySelectorAll('input[type="radio"], label, li, button, [role="radio"]'));

    if (optionElements.length < 2) {
      // Try one more level up
      parent = parent.parentElement;
      optionElements = Array.from(parent.querySelectorAll('input[type="radio"], label, li, button, [role="radio"]'));
    }

    const quizData = parseQuizData(clickedEl, optionElements);
    
    disableSelectionMode();

    if (quizData && quizData.options.length >= 2) {
      activeQuestion = quizData;
      solveQuestion(quizData.questionText, quizData.options);
    } else {
      // Use the element text directly and prompt user to answer based on text
      activeQuestion = {
        questionText: questionText,
        options: []
      };
      solveQuestion(questionText, []);
    }
  }

  // Core Solve logic: Call Background script to request AI interpretation
  function solveQuestion(questionText, options) {
    switchState('loading');
    loadingTitle.textContent = "Analyzing Question...";
    
    // Safely query storage to customize the loading description with the active provider
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.get(['aiProvider', 'lmstudioModel', 'ollamaModel'], (items) => {
        const provider = items.aiProvider || 'gemini';
        let providerName = 'Gemini 2.5 Flash';
        if (provider === 'lmstudio') {
          providerName = `LM Studio (${items.lmstudioModel || 'qwen-3-8b-instruct'})`;
        } else if (provider === 'ollama') {
          providerName = `Ollama (${items.ollamaModel || 'llama3'})`;
        }
        loadingDesc.textContent = `Analyzing the question using ${providerName}...`;
      });
    } else {
      loadingDesc.textContent = "AI is thinking, please wait...";
    }

    clearHighlights();

    const optionsTextArray = options.map(opt => opt.text);

    chrome.runtime.sendMessage(
      {
        action: 'solve_question',
        question: questionText,
        options: optionsTextArray
      },
      (response) => {
        // Check for extension context invalidation
        if (chrome.runtime.lastError) {
          showError(`Extension communication failed: ${chrome.runtime.lastError.message}`);
          return;
        }

        if (!response || !response.success) {
          showError(response?.error || 'Unknown error occurred while contacting AI.');
          return;
        }

        displayResult(response.data, options);
      }
    );
  }

  function showError(message) {
    switchState('result');
    resQuestion.textContent = activeQuestion?.questionText || "Error occurred";
    resAnswer.textContent = "Unable to solve question";
    resAnswer.style.borderColor = "rgba(239, 68, 68, 0.3)";
    resAnswer.style.backgroundColor = "rgba(239, 68, 68, 0.08)";
    resAnswer.style.color = "#fca5a5";

    resExplanation.innerHTML = `
      <div class="error-box">
        <strong>Error:</strong> ${message}<br><br>
        <em>Please ensure your API settings and keys are correctly configured in the extension popup.</em>
      </div>
    `;
    resExpSection.style.display = 'block';
    btnReClick.style.display = 'none';

    // Auto-Solve: If error, stop auto solving so user can inspect
    if (config.autoSolveActive) {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.set({ autoSolveActive: false });
      }
    }
  }

  function displayResult(result, options) {
    switchState('result');
    resQuestion.textContent = activeQuestion.questionText;

    const correctIndex = result.correctIndex;
    const explanation = result.explanation;

    // Reset styles
    resAnswer.style.borderColor = "";
    resAnswer.style.backgroundColor = "";
    resAnswer.style.color = "";

    if (correctIndex >= 0 && correctIndex < options.length) {
      const correctOption = options[correctIndex];
      resAnswer.textContent = correctOption.text;

      // Handle UI highlighting
      if (config.highlightAnswer) {
        correctOption.element.classList.add('ai-solved-highlight');
        
        // Scroll to highlighted element if not visible
        correctOption.element.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }

      // Handle Auto Clicking
      if (config.autoClick || config.autoSolveActive) {
        clickOptionElement(correctOption.element);
      } else {
        // Show "Click Answer" helper button in the panel
        btnReClick.style.display = 'block';
        btnReClick.onclick = () => {
          clickOptionElement(correctOption.element);
        };
      }
    } else {
      // Freeform or index not in list
      resAnswer.textContent = result.suggestedAnswerText || "Unable to determine correct choice";
      btnReClick.style.display = 'none';
    }

    if (config.showExplanation && explanation) {
      resExplanation.textContent = explanation;
      resExpSection.style.display = 'block';
    } else {
      resExpSection.style.display = 'none';
    }

    // Auto-Solve: click the Next button/Finish attempt button
    if (config.autoSolveActive) {
      loadingTitle.textContent = "Moving to Next...";
      loadingDesc.textContent = "Auto-advancing in 2 seconds...";
      switchState('loading');

      setTimeout(() => {
        const nextBtn = findNextButton();
        if (nextBtn) {
          nextBtn.click();
        } else {
          if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
            chrome.storage.local.set({ autoSolveActive: false }, () => {
              switchState('ready');
            });
          } else {
            switchState('ready');
          }
        }
      }, 2000);
    }
  }

  function clickOptionElement(element) {
    try {
      // Find direct input inside container or the container itself
      const clickTarget = element.querySelector('input, [role="radio"]') || element;
      
      // Dispatch standard click events to trigger JS frameworks
      const mousedown = new MouseEvent('mousedown', { bubbles: true, cancelable: true, view: window });
      const mouseup = new MouseEvent('mouseup', { bubbles: true, cancelable: true, view: window });
      const click = new MouseEvent('click', { bubbles: true, cancelable: true, view: window });
      
      clickTarget.dispatchEvent(mousedown);
      clickTarget.dispatchEvent(mouseup);
      clickTarget.dispatchEvent(click);

      if (clickTarget.tagName === 'INPUT') {
        clickTarget.checked = true;
        clickTarget.dispatchEvent(new Event('change', { bubbles: true }));
        clickTarget.dispatchEvent(new Event('input', { bubbles: true }));
      }
    } catch (e) {
      console.error("Failed to click option element:", e);
    }
  }

  // Trigger initialization
  init();

})();
