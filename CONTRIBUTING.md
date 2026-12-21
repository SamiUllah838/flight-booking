# Contributing to FareGlide

Thanks for checking out FareGlide.

## Local Development

1. Fork the repository and clone your copy.
2. Install dependencies with `npm install`.
3. Create a local `.env` file with your Supabase credentials (never commit `.env` or `.mcp.json`).
4. Start the app with `npm start` and open `http://localhost:3000/` so API calls for booking and cancellation work properly.

## Submitting Changes

1. Create a feature branch from `main` (for example, `git checkout -b fix-seat-legend`).
2. Test seat selection, receipt printing (`Rs.`), and cancellation locally.
3. Open a pull request targeting `main` and verify the Netlify Deploy Preview before merging.
