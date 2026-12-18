# Contributing to EduBridge Pakistan

Thank you for helping improve **EduBridge Pakistan** for Sindh Board Class 9 & 10 students!

## Development Workflow

1. Install dependencies with npm:
   ```bash
   npm ci
   ```
2. Copy `.env.example` to `.env` for local configuration. Never commit `.env`, `data/`, or `uploads/`.
3. Run the development server:
   ```bash
   npm run dev
   ```
4. Before submitting a pull request, make sure all checks pass locally:
   ```bash
   npm run typecheck
   npm run lint
   npm test
   npm run build
   ```

## Guidelines

- **Keep existing curriculum features intact**: Do not remove working study modules, blueprints, or offline fallback paths.
- **Syllabus accuracy**: When adding Sindh Textbook Board (STBB) or BISE/BSEK questions, match official textbook definitions, units, and paper patterns.
- **Security hygiene**: Validate all route inputs in `server/utils/validation.ts`, update `firestore.rules` alongside `firebase-blueprint.json`, and never log secrets or personal user data.
