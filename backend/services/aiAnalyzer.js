const { GoogleGenerativeAI } = require('@google/generative-ai');

async function analyzeResumeWithAI(input) {
  console.log('=== AI ANALYZER SERVICE STARTED ===');

  const resumeText = typeof input === 'string' ? input : input?.resumeText;
  const pdfBuffer = typeof input === 'object' && input !== null ? input.pdfBuffer : null;

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!resumeText && !pdfBuffer) throw new Error('Resume text or PDF buffer is required for analysis');
  if (!apiKey) throw new Error('Gemini API key is not configured');

  const genAI = new GoogleGenerativeAI(apiKey);
  const primaryModel = process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash';
  const candidateModels = [
    ...new Set([
      primaryModel,
      'gemini-3.5-flash-lite',
      'gemini-3.6-flash',
      'gemini-flash-latest',
    ]),
  ];

  const baseInstructions = `You are an expert career coach. Analyze the provided resume.

CRITICAL INSTRUCTIONS:
1. Respond ONLY with a JSON object, no extra text, markdown, or emojis.
2. The JSON must have EXACT keys and structure:

{
  "summary": "concise professional summary in 2-3 sentences",
  "strengths": ["strength1", "strength2", "strength3", "strength4"],
  "suggestion": "one actionable suggestion for improvement",
  "overallScore": 85
}`;

  const contentPayload = resumeText
    ? `${baseInstructions}\n\nResume Text:\n---\n${resumeText.substring(0, 15000)}\n---\n`
    : [
        { inlineData: { mimeType: 'application/pdf', data: pdfBuffer.toString('base64') } },
        { text: baseInstructions },
      ];

  try {
    let text = null;
    let lastError = null;

    for (const modelName of candidateModels) {
      try {
        const model = genAI.getGenerativeModel(
          {
            model: modelName,
            generationConfig: {
              temperature: 0.1,
              topP: 0.1,
              topK: 1,
              maxOutputTokens: 2048,
              responseMimeType: 'application/json',
            },
          },
          { timeout: 20000 }
        );
        const result = await model.generateContent(contentPayload, { timeout: 20000 });
        const response = await result.response;
        text = response.text();
        break;
      } catch (err) {
        lastError = err;
        const msg = err?.message || '';
        const lower = msg.toLowerCase();
        const shouldFallback =
          msg.includes('503') ||
          msg.includes('429') ||
          msg.includes('404') ||
          lower.includes('high demand') ||
          lower.includes('not found') ||
          lower.includes('no longer available') ||
          lower.includes('timeout') ||
          lower.includes('aborted');
        if (!shouldFallback) throw err;
        console.warn(`Model ${modelName} unavailable (${msg.split('\n')[0]}), trying fallback...`);
      }
    }

    if (!text) throw lastError || new Error('Empty response from Gemini API');

    // Cleaning response to JSON
    let cleanedText = text
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .replace(/^[\s\S]*?(\{)/, '$1')
      .replace(/(\})[\s\S]*$/, '$1')
      .trim();

    if (!cleanedText.startsWith('{') || !cleanedText.endsWith('}')) {
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (jsonMatch) cleanedText = jsonMatch[0];
      else throw new Error('No JSON object found in AI response');
    }

    const jsonResponse = JSON.parse(cleanedText);

    // Validation
    const requiredFields = ['summary', 'strengths', 'suggestion', 'overallScore'];
    const missingFields = requiredFields.filter(field => !(field in jsonResponse));
    if (missingFields.length > 0) throw new Error(`Missing required fields: ${missingFields.join(', ')}`);

    if (typeof jsonResponse.summary !== 'string' || !jsonResponse.summary.trim()) {
      throw new Error('Invalid AI response: summary must be a non-empty string');
    }
    if (!Array.isArray(jsonResponse.strengths) || jsonResponse.strengths.length === 0) {
      throw new Error('Invalid AI response: strengths must be a non-empty array');
    }
    if (typeof jsonResponse.suggestion !== 'string' || !jsonResponse.suggestion.trim()) {
      throw new Error('Invalid AI response: suggestion must be a non-empty string');
    }
    const score = Number(jsonResponse.overallScore);
    if (!Number.isFinite(score) || score < 0 || score > 100) {
      throw new Error('Invalid AI response: overallScore must be a number between 0 and 100');
    }

    return {
      summary: jsonResponse.summary.trim(),
      strengths: jsonResponse.strengths.map((s) => String(s).trim()).filter(Boolean),
      suggestion: jsonResponse.suggestion.trim(),
      overallScore: Math.round(score),
    };
  } catch (err) {
    console.error('AI Analysis Error:', err.message);
    throw new Error(`AI analysis failed: ${err.message}`);
  }
}

module.exports = { analyzeResumeWithAI };
