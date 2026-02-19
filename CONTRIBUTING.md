# Contributing to JobPilot AI

Thanks for your interest in contributing! 🎉

## How to Contribute

### Reporting Bugs

- Open an [issue](../../issues) with a clear description
- Include steps to reproduce, expected vs actual behavior
- Attach relevant Apps Script execution logs if possible

### Suggesting Features

- Open an [issue](../../issues) with the `enhancement` label
- Describe the use case and how it would help job seekers

### Submitting Code

1. **Fork** the repo
2. **Create a branch**: `git checkout -b feature/your-feature`
3. **Make your changes** in the `src/` directory
4. **Test locally** using [CLASP](https://github.com/google/clasp) or by copying files to Apps Script
5. **Commit**: `git commit -m 'Add your feature'`
6. **Push**: `git push origin feature/your-feature`
7. **Open a Pull Request**

### Development Setup

```bash
# Install CLASP for local development
npm install -g @google/clasp

# Login to your Google account
clasp login

# Clone your Apps Script project
clasp clone <SCRIPT_ID>

# Push changes to Apps Script
clasp push
```

See [SETUP.md](SETUP.md#-advanced-local-development-with-clasp) for more details.

## Code Style

- Use `var` (not `let`/`const`) — Apps Script's V8 runtime supports ES6, but `var` keeps compatibility
- Add JSDoc comments for all public functions
- Keep functions focused and modular
- Use descriptive error messages that guide users to solutions

## Project Structure

All source code lives in `src/`. Each `.gs` file is a module:

| File | Purpose |
|---|---|
| `Code.gs` | Entry point, menu, orchestration |
| `GeminiService.gs` | Gemini API wrapper |
| `JobSearch.gs` | Job search (scrapers + AI) |
| `JobMatcher.gs` | Resume-job matching |
| `EmailDrafter.gs` | Email generation |
| `GmailService.gs` | Gmail draft management |
| `ResumeParser.gs` | Resume analysis |
| `SheetManager.gs` | Sheets CRUD operations |
| `Config.gs` | Settings management |
| `Utils.gs` | Shared utilities |
| `Sidebar.html` | Sidebar UI |

## License

By contributing, you agree that your contributions will be licensed under the MIT License.
