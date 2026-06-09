// Listen for messages from the content script
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'solve_question') {
    handleSolveQuestion(message.question, message.options)
      .then(result => sendResponse({ success: true, data: result }))
      .catch(error => sendResponse({ success: false, error: error.message }));
    
    return true; // Keeps the message channel open for async response
  }
});

async function handleSolveQuestion(question, options) {
  // Retrieve configurations
  const storage = await chrome.storage.local.get(['aiProvider', 'apiKey', 'lmstudioUrl', 'lmstudioModel', 'ollamaUrl', 'ollamaModel']);
  const provider = storage.aiProvider || 'gemini';

  // Format options for the prompt
  const optionsText = options.length > 0 
    ? options.map((opt, idx) => `${idx}: "${opt}"`).join('\n')
    : "(No options parsed. Provide the text answer directly.)";

  const prompt = `You are an AI Quiz Assistant. Analyze the following quiz question and choose the correct answer index from the provided options. If no options are provided, determine the correct answer.

Question:
${question}

Options:
${optionsText}

Identify the correct option index (0-based) and provide a concise explanation. Also, provide the direct text of the correct answer in the suggestedAnswerText field (regardless of whether options are provided).

You MUST respond in JSON format matching this schema:
{
  "correctIndex": <number: index of option or -1>,
  "suggestedAnswerText": "<string: text of correct answer>",
  "explanation": "<string: brief explanation>"
}`;

  if (provider === 'lmstudio') {
    return solveWithLmStudio(prompt, storage.lmstudioUrl, storage.lmstudioModel);
  } else if (provider === 'ollama') {
    return solveWithOllama(prompt, storage.ollamaUrl, storage.ollamaModel);
  } else {
    return solveWithGemini(prompt, storage.apiKey);
  }
}

async function solveWithOllama(prompt, url, model) {
  const serverUrl = url || 'http://localhost:11434';
  const modelName = model || 'llama3';
  const apiUrl = `${serverUrl}/api/chat`;

  const requestBody = {
    model: modelName,
    messages: [
      {
        role: "user",
        content: prompt
      }
    ],
    format: {
      type: "object",
      properties: {
        correctIndex: {
          type: "integer"
        },
        suggestedAnswerText: {
          type: "string"
        },
        explanation: {
          type: "string"
        }
      },
      required: ["correctIndex", "suggestedAnswerText", "explanation"]
    },
    stream: false
  };

  try {
    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(requestBody)
    });

    if (!response.ok) {
      throw new Error(`Ollama returned status ${response.status}. Make sure Ollama is running and model "${modelName}" is pulled.`);
    }

    const data = await response.json();
    const responseText = data.message?.content;

    if (!responseText) {
      throw new Error('Empty response from Ollama.');
    }

    const parsedResult = JSON.parse(responseText.trim());
    return {
      correctIndex: parsedResult.correctIndex,
      suggestedAnswerText: parsedResult.suggestedAnswerText,
      explanation: parsedResult.explanation
    };
  } catch (error) {
    console.error('Ollama solve error:', error);
    throw new Error(`Failed to solve using Ollama on ${serverUrl}. Error: ${error.message}`);
  }
}

async function solveWithGemini(prompt, apiKey) {
  if (!apiKey) {
    throw new Error('Gemini API Key is missing. Please set it in the extension settings.');
  }

  const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;

  const requestBody = {
    contents: [
      {
        role: "user",
        parts: [
          { text: prompt }
        ]
      }
    ],
    generationConfig: {
      responseMimeType: "application/json",
      responseSchema: {
        type: "OBJECT",
        properties: {
          correctIndex: {
            type: "INTEGER",
            description: "The 0-based index of the correct option. Return -1 if no option is correct or if no options were provided."
          },
          suggestedAnswerText: {
            type: "STRING",
            description: "The direct text string of the correct answer."
          },
          explanation: {
            type: "STRING",
            description: "A brief, clear explanation of why this answer is correct."
          }
        },
        required: ["correctIndex", "suggestedAnswerText", "explanation"]
      }
    }
  };

  try {
    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(requestBody)
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      const errorMessage = errorData.error?.message || `HTTP ${response.status}`;
      throw new Error(`Gemini API Error: ${errorMessage}`);
    }

    const data = await response.json();
    const responseText = data.candidates?.[0]?.content?.parts?.[0]?.text;

    if (!responseText) {
      throw new Error('Empty response from Gemini API.');
    }

    const parsedResult = JSON.parse(responseText.trim());
    return {
      correctIndex: parsedResult.correctIndex,
      suggestedAnswerText: parsedResult.suggestedAnswerText,
      explanation: parsedResult.explanation
    };
  } catch (error) {
    console.error('Gemini solve error:', error);
    throw error;
  }
}

async function solveWithLmStudio(prompt, url, model) {
  const serverUrl = url || 'http://localhost:1234';
  const modelName = model || 'qwen-3-8b-instruct';
  const apiUrl = `${serverUrl}/v1/chat/completions`;

  const requestBody = {
    model: modelName,
    messages: [
      {
        role: "user",
        content: prompt
      }
    ],
    response_format: { type: "json_object" },
    temperature: 0.1
  };

  try {
    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(requestBody)
    });

    if (!response.ok) {
      throw new Error(`LM Studio returned status ${response.status}. Make sure LM Studio is running and local server is started on ${serverUrl}.`);
    }

    const data = await response.json();
    const responseText = data.choices?.[0]?.message?.content;

    if (!responseText) {
      throw new Error('Empty response from LM Studio.');
    }

    const parsedResult = JSON.parse(responseText.trim());
    return {
      correctIndex: parsedResult.correctIndex,
      suggestedAnswerText: parsedResult.suggestedAnswerText,
      explanation: parsedResult.explanation
    };
  } catch (error) {
    console.error('LM Studio solve error:', error);
    throw new Error(`Failed to solve using LM Studio on ${serverUrl}. Error: ${error.message}`);
  }
}
