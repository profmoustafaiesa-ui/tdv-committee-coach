# Gemini API Official Reference (December 2026 Baseline)

- **Base URL:** `https://generativelanguage.googleapis.com`
- **Authentication:** `x-goog-api-key: $GEMINI_API_KEY` header (supports both `AQ.` and `AIzaSy` keys)
- **Primary Endpoint (Default):** `POST /v1beta/interactions` (flagship model: `gemini-3.8-flash`)
- **Models Discovery Endpoint:** `GET /v1beta/models`
- **Live Real-Time Voice/Video Endpoint:** `WSS BidiGenerateContent` (`/api-reference/live`)
- **Custom Voices Endpoint:** `POST /v1beta/voices`
- **Legacy Unary/Multimodal Endpoint (still supported):** `POST /v1beta/models/{model}:generateContent`
- **Official Docs:** `https://aistudio.google.com/llms.txt`
