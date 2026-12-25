# Hearth home assistant

Hearth uses a photo from your camera or an uploaded image to help with laundry, ingredients in your fridge, and cooking in your oven. Suggestions come from a vision model running on your own computer.

## Run locally

1. Install [Node.js](https://nodejs.org/) 20 or newer and [Ollama](https://ollama.com/download).
2. Download a vision model in a terminal:

   ```powershell
   ollama pull qwen2.5vl:3b
   ```

3. Keep Ollama running. If it is not already running, start `ollama serve`.
4. Open a terminal in this `hearth` folder and start the application:

   ```powershell
   npm start
   ```

   There are no npm dependencies to install. You can also run `node server.mjs` directly.

5. Open [Hearth on localhost](http://localhost:4173). In Settings, choose Ollama, endpoint `http://localhost:11434`, model `qwen2.5vl:3b`, and test the connection. Keep the local proxy enabled.
6. Choose Laundry, Fridge, or Oven, take or upload a clear photo, add your question, and request a suggestion.

Choose a model that supports images. A text-only model cannot analyze a photograph. A larger model may produce better results but needs more memory. The first request may take longer while the model loads. The default Qwen model was already installed on this computer when the app was built. See [Ollama's vision documentation](https://docs.ollama.com/capabilities/vision) and [Qwen 2.5 VL model information](https://ollama.com/library/qwen2.5vl).

For LM Studio or another OpenAI-compatible local server, choose the OpenAI-compatible provider, enter its server address (for example `http://localhost:1234/v1`), and use the exact ID of a loaded vision model. The optional API key is kept only for the current browser session.

## Camera and privacy

Allow camera access when your browser prompts you. Camera capture works on localhost and HTTPS. Upload a photo if your camera is unavailable. The local server binds only to `127.0.0.1`; other devices on your network cannot access it.

The local proxy sends the photo and question only to the local model address you configure. It permits loopback and private LAN IP addresses, rejects public hosts and redirects, and does not store photos, prompts, model output, or API keys on the server. Saved suggestions contain text and your question, but no photo, and are kept in this browser only. You can delete them in Saved suggestions. Settings persist in this browser; an optional API key lasts for this tab session only. Fonts and photographs are bundled with the app, so the interface makes no third-party asset requests.

## Hosted website

The hosted static site provides the same interface, but a cloud server cannot access a model on your computer. The hosted page must connect directly from your browser to your local model, which may require both browser local-network permission and model-server CORS configuration. Some browsers block an HTTPS page from reaching an HTTP local server. **Running this app on localhost is the recommended path for local model analysis.**

For a direct browser connection to Ollama, configure `OLLAMA_ORIGINS` with the exact hosted origin and restart Ollama. On Windows, quit the Ollama tray application, set the environment variable through Windows Environment Variables, and relaunch Ollama. Avoid a wildcard origin. See [Ollama's documented configuration](https://docs.ollama.com/faq#how-can-i-allow-additional-web-origins-to-access-ollama).

## Checks

```powershell
npm test
```

Tests cover local proxy forwarding, origin restrictions, public-address and redirect rejection, input validation, static path traversal, and model-client behavior. To change the local port in PowerShell:

```powershell
$env:PORT = '4174'
npm start
```

The app's `dist/` folder is the deployable static website. `server.mjs` is needed only for the local same-origin proxy and local preview.
