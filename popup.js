document.addEventListener('DOMContentLoaded', () => {
  const aiProviderSelect = document.getElementById('aiProvider');
  const geminiSection = document.getElementById('geminiSection');
  const lmstudioSection = document.getElementById('lmstudioSection');
  const ollamaSection = document.getElementById('ollamaSection');
  
  const apiKeyInput = document.getElementById('apiKey');
  const toggleVisibilityBtn = document.getElementById('toggleVisibility');
  
  const lmstudioUrlInput = document.getElementById('lmstudioUrl');
  const lmstudioModelInput = document.getElementById('lmstudioModel');
  
  const ollamaUrlInput = document.getElementById('ollamaUrl');
  const ollamaModelInput = document.getElementById('ollamaModel');
  
  const autoClickInput = document.getElementById('autoClick');
  const highlightAnswerInput = document.getElementById('highlightAnswer');
  const showExplanationInput = document.getElementById('showExplanation');
  const autoSolveQuizInput = document.getElementById('autoSolveQuiz');
  const saveBtn = document.getElementById('saveBtn');
  const statusMessage = document.getElementById('statusMessage');

  // Load saved configurations
  chrome.storage.local.get(
    ['aiProvider', 'apiKey', 'lmstudioUrl', 'lmstudioModel', 'ollamaUrl', 'ollamaModel', 'autoClick', 'highlightAnswer', 'showExplanation', 'autoSolveQuiz'],
    (items) => {
      const provider = items.aiProvider || 'gemini';
      aiProviderSelect.value = provider;
      toggleProviderSections(provider);

      if (items.apiKey) apiKeyInput.value = items.apiKey;
      lmstudioUrlInput.value = items.lmstudioUrl || 'http://localhost:1234';
      lmstudioModelInput.value = items.lmstudioModel || 'qwen-3-8b-instruct';
      ollamaUrlInput.value = items.ollamaUrl || 'http://localhost:11434';
      ollamaModelInput.value = items.ollamaModel || 'llama3';

      autoClickInput.checked = items.autoClick !== false; // Default to true
      highlightAnswerInput.checked = items.highlightAnswer !== false; // Default to true
      showExplanationInput.checked = items.showExplanation !== false; // Default to true
      autoSolveQuizInput.checked = items.autoSolveQuiz === true; // Default to false
    }
  );

  // Switch sections dynamically on change
  aiProviderSelect.addEventListener('change', (e) => {
    toggleProviderSections(e.target.value);
  });

  function toggleProviderSections(provider) {
    geminiSection.classList.add('hidden');
    lmstudioSection.classList.add('hidden');
    ollamaSection.classList.add('hidden');

    if (provider === 'gemini') {
      geminiSection.classList.remove('hidden');
    } else if (provider === 'lmstudio') {
      lmstudioSection.classList.remove('hidden');
    } else if (provider === 'ollama') {
      ollamaSection.classList.remove('hidden');
    }
  }

  // Toggle API Key visibility
  toggleVisibilityBtn.addEventListener('click', () => {
    if (apiKeyInput.type === 'password') {
      apiKeyInput.type = 'text';
      toggleVisibilityBtn.textContent = '🙈';
    } else {
      apiKeyInput.type = 'password';
      toggleVisibilityBtn.textContent = '👁️';
    }
  });

  // Save configurations
  saveBtn.addEventListener('click', () => {
    const aiProvider = aiProviderSelect.value;
    const apiKey = apiKeyInput.value.trim();
    const lmstudioUrl = lmstudioUrlInput.value.trim();
    const lmstudioModel = lmstudioModelInput.value.trim();
    const ollamaUrl = ollamaUrlInput.value.trim();
    const ollamaModel = ollamaModelInput.value.trim();
    const autoClick = autoClickInput.checked;
    const highlightAnswer = highlightAnswerInput.checked;
    const showExplanation = showExplanationInput.checked;
    const autoSolveQuiz = autoSolveQuizInput.checked;

    if (aiProvider === 'gemini' && !apiKey) {
      showStatus('Please enter a Gemini API Key.', 'error');
      return;
    }
    if (aiProvider === 'lmstudio' && (!lmstudioUrl || !lmstudioModel)) {
      showStatus('Please enter LM Studio Server URL and Model Name.', 'error');
      return;
    }
    if (aiProvider === 'ollama' && (!ollamaUrl || !ollamaModel)) {
      showStatus('Please enter Ollama Server URL and Model Name.', 'error');
      return;
    }

    chrome.storage.local.set(
      {
        aiProvider,
        apiKey,
        lmstudioUrl,
        lmstudioModel,
        ollamaUrl,
        ollamaModel,
        autoClick,
        highlightAnswer,
        showExplanation,
        autoSolveQuiz
      },
      () => {
        showStatus('Configuration saved successfully!', 'success');
      }
    );
  });

  function showStatus(message, type) {
    statusMessage.textContent = message;
    statusMessage.className = `status-msg ${type}`;
    statusMessage.classList.remove('hidden');

    setTimeout(() => {
      statusMessage.classList.add('hidden');
    }, 3000);
  }
});
