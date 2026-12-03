# Shared code

- `Components/ui.js`: reusable UI controls and dialogs.
- `Workspace/`: shared workspace state, navigation and events.
- `Utilities/api.js`: browser API client and tab scope.
- `Utilities/dates.js`: private server-side date validation.
- `Styles/`: original shared stylesheets, unchanged bytes and order.
- `Assets/`: logos and favicon.

Browser URLs are unchanged. Only explicitly listed public files are served by Core/Server/server.js; the private date validator and package metadata are not public.
