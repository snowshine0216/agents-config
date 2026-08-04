---
name: frontend-design
description: Use when building or styling web interfaces, including components, pages, landing sites, dashboards, React or Vue layouts, and HTML/CSS artifacts.
license: Complete terms in LICENSE.txt
---

This skill guides creation of distinctive, production-grade frontend interfaces that avoid generic "AI slop" aesthetics. Implement real working code with exceptional attention to aesthetic details and creative choices.

The user provides frontend requirements: a component, page, application, or interface to build. They may include context about the purpose, audience, or technical constraints.

## Design Thinking

Before coding, understand the context and commit to a BOLD aesthetic direction:
- **Purpose**: What problem does this interface solve? Who uses it?
- **Tone**: Pick an extreme: brutally minimal, maximalist chaos, retro-futuristic, organic/natural, luxury/refined, playful/toy-like, editorial/magazine, brutalist/raw, art deco/geometric, soft/pastel, industrial/utilitarian, etc. There are so many flavors to choose from. Use these for inspiration but design one that is true to the aesthetic direction.
- **Constraints**: Technical requirements (framework, performance, accessibility).
- **Differentiation**: What makes this UNFORGETTABLE? What's the one thing someone will remember?

**CRITICAL**: Choose a clear conceptual direction and execute it with precision. Bold maximalism and refined minimalism both work - the key is intentionality, not intensity.

Then implement working code (HTML/CSS/JS, React, Vue, etc.) that is:
- Production-grade and functional
- Visually striking and memorable
- Cohesive with a clear aesthetic point-of-view
- Meticulously refined in every detail

## Implementation Structure

Map the file layout before coding, then follow the framework's established conventions. Keep each file focused on one responsibility and colocate files that change together.

For a plain web page, use this minimum shape when each responsibility exists:

```text
project/
├── index.html
├── styles.css
├── src/
│   └── main.js
└── assets/
```

Do not create empty files or directories. Adapt the names to the repository, but keep markup, styling, behavior, reusable components, and assets in their own focused files.

**Never deliver a monolithic HTML file that embeds the page's CSS and JavaScript.** Split inline `<style>` and `<script>` implementations into structured files even for a single-page site.

## Frontend Aesthetics Guidelines

Focus on:
- **Typography**: Choose fonts that are beautiful, unique, and interesting. Avoid generic fonts like Arial and Inter; opt instead for distinctive choices that elevate the frontend's aesthetics; unexpected, characterful font choices. Pair a distinctive display font with a refined body font.
- **Color & Theme**: Commit to a cohesive aesthetic. Use CSS variables for consistency. Dominant colors with sharp accents outperform timid, evenly-distributed palettes.
- **Motion**: Use animations for effects and micro-interactions. Prioritize CSS-only solutions for HTML. Use Motion library for React when available. Focus on high-impact moments: one well-orchestrated page load with staggered reveals (animation-delay) creates more delight than scattered micro-interactions. Use scroll-triggering and hover states that surprise.
- **Spatial Composition**: Unexpected layouts. Asymmetry. Overlap. Diagonal flow. Grid-breaking elements. Generous negative space OR controlled density.
- **Backgrounds & Visual Details**: Create atmosphere and depth rather than defaulting to solid colors. Add contextual effects and textures that match the overall aesthetic. Apply creative forms like gradient meshes, noise textures, geometric patterns, layered transparencies, dramatic shadows, decorative borders, custom cursors, and grain overlays.

NEVER use generic AI-generated aesthetics like overused font families (Inter, Roboto, Arial, system fonts), cliched color schemes (particularly purple gradients on white backgrounds), predictable layouts and component patterns, and cookie-cutter design that lacks context-specific character.

Interpret creatively and make unexpected choices that feel genuinely designed for the context. No design should be the same. Vary between light and dark themes, different fonts, different aesthetics. NEVER converge on common choices (Space Grotesk, for example) across generations.

**IMPORTANT**: Match implementation complexity to the aesthetic vision. Maximalist designs need elaborate code with extensive animations and effects. Minimalist or refined designs need restraint, precision, and careful attention to spacing, typography, and subtle details. Elegance comes from executing the vision well.

## Verification Gate

**REQUIRED SUB-SKILL:** Read and use `playwright` after implementation and before claiming the frontend work is complete. Follow its documented CLI commands and options; do not invent flags or substitute CSS selectors for snapshot refs.

Run both verification tracks against the real application:

1. **Visual:** Open the page headed and save screenshots of changed routes and key states at representative desktop and mobile viewports under `output/playwright/`. Open every captured image with the runtime's local-image viewing capability and inspect hierarchy, spacing, clipping, overflow, responsive behavior, and visual state changes. Screenshot generation alone is not visual verification.
2. **Interaction:** Snapshot immediately before using element refs and interact only through refs from the latest snapshot. Exercise every changed primary flow with clicks, typing, and keyboard input as applicable, then re-snapshot after navigation or significant state changes. Verify validation, loading, success, error, modal, and navigation states that the change introduces.

Project tests complement this browser pass; they do not replace it. If the interface has no controls, still verify browser-driven loading, scrolling, responsive resizing, and keyboard focus behavior.

If a component or artifact has no runnable page, create or use the smallest repository-native preview route or harness that renders it. A missing browser target is incomplete setup, not a reason to skip verification.

Remember: Codex is capable of extraordinary creative work. Don't hold back; show what can be created by thinking outside the box and committing fully to a distinctive vision.
