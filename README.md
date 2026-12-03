# Rajveersinh Vishal Pardeshi — Mathematical Research Portfolio

Personal research portfolio and interactive computational site for Rajveersinh Vishal Pardeshi (independent mathematical researcher, Pune, Maharashtra, India, age 16).

## Overview

This site presents mathematical preprints, compiler and algorithm projects, interactive numerical simulations, and a locally generated CV. It runs offline with no external CDNs, font APIs, cloud databases, or telemetry, backed by a service worker and relative-path static builds.

Key parts of the site:
- Three CSS-variable themes: Night Study (default dark espresso slate), Paper (light reading mode), and Amber CRT (DEC VT220 scanline overlay).
- Interactive canvas backgrounds in `AsciiDitherCanvas.tsx` using a 4x4 Bayer dithering matrix, mathematical glyphs, and cursor-trail physics.
- Dedicated project demos for compiler lowering pipelines, hydraulic erosion, and lower convex hull decoders.
- Client-side and build-time vector PDF and Markdown CV generation via `jspdf` from the typed data files in `src/data/`.

## Directory Layout

```
rajveersinh-is-dev.github.io/
├── public/
│   ├── favicon.svg
│   ├── icons.svg
│   ├── manifest.json
│   ├── og-image.png
│   ├── portrait.jpg
│   ├── sw.js
│   ├── Rajveersinh_Vishal_Pardeshi_CV.pdf
│   └── Rajveersinh_Vishal_Pardeshi_CV.md
├── scripts/
│   ├── build-static-cv.ts                # Builds the static PDF CV and copies the Markdown CV to dist/
│   └── generate-og-image.ts              # Generates the Open Graph preview image
├── src/
│   ├── components/
│   │   ├── common/                       # Cursor, BlueprintGutter, MathTerminal, ErrorBoundary, etc.
│   │   ├── layout/                       # Navbar, Footer, CommandPalette (Ctrl+K / Cmd+K)
│   │   ├── sections/                     # Hero, About, ResearchInterests, Projects, Preprints,
│   │   │                                 # Achievements, SkillsLandscape, Education, ConnectionsGraph,
│   │   │                                 # Playground, Contact
│   │   └── visuals/                      # AsciiDitherCanvas, ManifoldSimulator, NumLang demos,
│   │                                     # PreprintInspectorModal, ProjectVisualDemo
│   ├── context/                          # Theme, reading mode, visual effects, audio, terminal state
│   ├── data/                             # Typed portfolio content and integrity checks
│   ├── test/                             # Vitest + Testing Library + jsdom test suites
│   ├── types/                            # TypeScript interfaces for content schemas
│   └── utils/                            # PDF CV generator, clipboard helper, audio feedback, observers
├── package.json
├── tailwind.config.js
└── vite.config.ts
```

## Setup and Development

Requires Node.js 18+ and npm 9+.

```bash
cd rajveersinh-is-dev.github.io
npm install
npm run dev
```

Vite serves the local dev server at `http://localhost:5173` by default.

## Production Build

```bash
npm run build
```

This runs:
1. TypeScript project type-checking (`tsc -b`).
2. Vite production bundling (`vite build`) with manual vendor chunks for `jspdf`, `lucide-react`, and `react`/`react-dom`.
3. Static CV compilation (`scripts/build-static-cv.ts`) to `public/` and `dist/`.
4. Open Graph image generation (`scripts/generate-og-image.ts`).

To preview the built `dist/` output locally:

```bash
npm run preview
```

## Offline Verification

Because `vite.config.ts` sets `base: './'` and bundles all assets locally, the `dist/` directory works over a local static server without internet access. You can verify this by building (`npm run build`), disconnecting from the network, and running `npm run preview`, or by running the test suite (`src/test/offline.test.ts` checks `dist/index.html` for remote `http://` or `https://` dependencies).

## Editing Content

Site copy, projects, preprints, education, and milestones live in `src/data/` so you do not need to edit React components to update content.

### Profile (`src/data/profile.ts`)

```typescript
export const profileData: ProfileData = {
  fullName: "Rajveersinh Vishal Pardeshi",
  age: 16,
  location: "Pune, Maharashtra, India",
  tagline: "Research in extremal combinatorics, computational geometry, and formal verification.",
  // ...
};
```

### Projects (`src/data/projects.ts`)

Append an entry matching `ProjectEntry`:

```typescript
{
  id: "new-system",
  name: "New System Name",
  conciseDescription: "Description of the mathematical or computational engine.",
  category: "Compiler Theory",
  technologies: ["Rust", "Lean 4"],
  motivation: "The theoretical and engineering motivation.",
  keyIdeas: ["Core principle 1", "Core principle 2"],
  status: "Active Research",
  githubUrl: "https://github.com/...",
  isFeatured: true,
  priority: 12,
  verified: true
}
```

### Preprints (`src/data/publications.ts`)

```typescript
{
  id: "zenodo-new",
  title: "Manuscript Title",
  shortAbstract: "Summary of mathematical findings and topological proofs.",
  researchArea: "Algebraic Topology",
  status: "Preprint",
  authors: ["Rajveersinh Vishal Pardeshi"],
  recordUrl: "https://zenodo.org/records/...",
  isPeerReviewed: false,
  verified: true
}
```

### Achievements (`src/data/achievements.ts`)

Update `description` or `details` for competition standings or Olympiad records.

### Regenerating the CV

After changing anything in `src/data/`, rebuild the static PDF and Markdown CV with:

```bash
npm run build:cv
```

Users can also trigger client-side PDF generation directly from the "CV (PDF)" button in the site header or hero.

## Testing and Linting

Run the Vitest suite and `oxlint`:

```bash
npm run test
npm run lint
```

Key test files under `src/test/`:
- `content.test.ts` checks profile fields, IIT Madras enrolment details, school education, preprint peer-review flags, featured projects, and skill reporting.
- `cv.test.ts` checks programmatic PDF generation, page count, layout, and `%PDF-` binary headers.
- `offline.test.ts` checks the production build for remote network dependencies, PWA manifest, service worker, and static CV files.
- `components.test.tsx` tests component rendering, command palette keyboard navigation, project hash routing and modals, Simplicial Homology interaction, and clipboard fallback.

## Content Guidelines

The data layer enforces several constraints via `validateContentIntegrity()` in `src/data/index.ts` and `src/test/content.test.ts`:
- Only verified education (IIT Madras BSc Aerospace enrolment, Eon Gyanankur Class XII) and practical experience (OnlineAirgun.com) are listed.
- Preprints are marked as unreviewed (`isPeerReviewed: false`).
- Ongoing competition standings (such as Kaggle Squares in Squares) are labeled as active ranks.
- Skills are grouped as topological clusters at an intermediate level rather than arbitrary percentage bars.
- Simulations in the Terrain Erosion Engine and Playground use discrete numerical approximations without inflated accuracy claims.
