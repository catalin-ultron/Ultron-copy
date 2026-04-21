---
name: src-design
description: Design system skill for src. Activate when building UI components, pages, or any visual elements. Provides exact color tokens, typography scale, spacing grid, component patterns, and craft rules. Read references/DESIGN.md before writing any CSS or JSX.
---

# src Design System

You are building UI for **src**. Dark-themed, warm palette, sans-serif typography (IBM Plex Sans), compact density on a 4px grid, expressive motion.

## Design Philosophy

- **Layered depth** — use shadow tokens to create a sense of physical layering. Each elevation level has a specific shadow.
- **Gradient accents** — gradients are used thoughtfully for emphasis, not decoration.
- **Type pairing** — IBM Plex Sans for body/UI text, Season Sans for headings/display. Never introduce a third typeface.
- **compact density** — 4px base grid. Every dimension is a multiple of 4.
- **warm palette** — the color temperature runs warm, matching the sans-serif typography.
- **Restrained accent** — `#ff8918` is the only pop of color. Used exclusively for CTAs, links, focus rings, and active states.
- **Expressive motion** — animations are an integral part of the experience. Use spring physics and layout animations.

## Color System

### Core Palette

| Role | Token | Hex | Use |
|------|-------|-----|-----|
| Background | `--background` | `#0a0a0a` | Page/app background |
| Surface | `--surface` | `#1a1a1a` | Cards, panels, modals |
| Text Primary | `--text-primary` | `#ffffff` | Headings, body text |
| Text Muted | `--text-muted` | `#999999` | Captions, placeholders |
| Accent | `--accent` | `#ff8918` | CTAs, links, focus rings |
| Border | `--border` | `#3d3d3d` | Dividers, card borders |

### Status Colors

| Status | Hex | Use |
|--------|-----|-----|
| Danger | `#da4e24` | Errors, destructive actions |

### Extended Palette

- `#e8622c` — Warm accent — hover glow or decorative highlight
- `#a22904`
- `#000000` — Deep background layer or shadow color
- **landing-border-light:** `#e5e5e5` — Light surface or highlight color
- **landing-border-subtle:** `#d4d4d4` — Secondary text, placeholder text

### CSS Variable Tokens

```css
--landing-bg-card: #232323;
--landing-border: #2a2a2a;
--landing-border-light: #e5e5e5;
--landing-border-strong: #3d3d3d;
--landing-border-subtle: #d4d4d4;
--landing-text-muted: #999999;
--landing-text-secondary: #666666;
```

## Typography

### Font Stack

- **IBM Plex Sans** — Heading 1, Heading 2, Heading 3
- **Season Sans** — Body, Caption

### Font Sources

```css
@font-face {
  font-family: "IBM Plex Sans";
  src: url("fonts/IBMPlexSans-SemiBold.ttf") format("truetype");
  font-weight: 600;
}
@font-face {
  font-family: "IBM Plex Sans";
  src: url("fonts/IBMPlexSans-Bold.ttf") format("truetype");
  font-weight: 700;
}
@font-face {
  font-family: "IBM Plex Sans";
  src: url("fonts/IBMPlexSans-Regular.ttf") format("truetype");
  font-weight: 400;
}
```

### Type Scale

| Role | Family | Size | Weight |
|------|--------|------|--------|
| Heading 1 | IBM Plex Sans | 48px / 3rem | 700 |
| Heading 2 | IBM Plex Sans | 32px / 2rem | 600 |
| Heading 3 | IBM Plex Sans | 24px / 1.5rem | 600 |
| Body | Season Sans | 16px / 1rem | 400 |
| Caption | Season Sans | 12px / 0.75rem | 400 |

### Typography Rules

- Body/UI: **IBM Plex Sans**, Headings: **Season Sans** — these are the only display fonts
- Max 3-4 font sizes per screen
- Headings: weight 600-700, body: weight 400
- Use color and opacity for text hierarchy, not additional font sizes
- Line height: 1.5 for body, 1.2 for headings

## Spacing & Layout

### Base Grid: 4px

Every dimension (margin, padding, gap, width, height) must be a multiple of **4px**.

### Spacing Scale

`2, 4, 8, 10, 14, 16, 18, 20, 28` px

### Spacing as Meaning

| Spacing | Use |
|---------|-----|
| 4-8px | Tight: related items (icon + label, avatar + name) |
| 12-16px | Medium: between groups within a section |
| 24-32px | Wide: between distinct sections |
| 48px+ | Vast: major page section breaks |

### Border Radius

Scale: `2px, 4px, 6px, 8px, 10px, 12px, 16px, 20px`
Default: `10px`

## Component Patterns

### Card

```css
.card {
  background: #1a1a1a;
  border: 1px solid #3d3d3d;
  border-radius: 10px;
  padding: 16px;
  box-shadow: 0 0 0 3px rgba(218,78,36,0.1);
}
```

```html
<div class="card">
  <h3>Card Title</h3>
  <p>Card content goes here.</p>
</div>
```

### Button

```css
/* Primary */
.btn-primary {
  background: #ff8918;
  color: #ffffff;
  border-radius: 10px;
  padding: 8px 16px;
  font-weight: 500;
  transition: opacity 150ms ease;
}
.btn-primary:hover { opacity: 0.9; }

/* Ghost */
.btn-ghost {
  background: transparent;
  border: 1px solid #3d3d3d;
  color: #ffffff;
  border-radius: 10px;
  padding: 8px 16px;
}
```

```html
<button class="btn-primary">Get Started</button>
<button class="btn-ghost">Learn More</button>
```

### Input

```css
.input {
  background: #0a0a0a;
  border: 1px solid #3d3d3d;
  border-radius: 10px;
  padding: 8px 10px;
  color: #ffffff;
  font-size: 14px;
}
.input:focus { border-color: #ff8918; outline: none; }
```

```html
<input class="input" type="text" placeholder="Search..." />
```

### Badge / Chip

```css
.badge {
  display: inline-flex;
  align-items: center;
  padding: 4px 8px;
  border-radius: 9999px;
  font-size: 12px;
  font-weight: 500;
  background: #1a1a1a;
  color: #999999;
}
```

```html
<span class="badge">New</span>
<span class="badge">Beta</span>
```

### Modal / Dialog

```css
.modal-backdrop { background: rgba(0, 0, 0, 0.6); }
.modal {
  background: #1a1a1a;
  border: 1px solid #3d3d3d;
  border-radius: 20px;
  padding: 20px;
  max-width: 480px;
  width: 90vw;
  box-shadow: 0 0 20px rgba(218,78,36,0.15);
}
```

```html
<div class="modal-backdrop">
  <div class="modal">
    <h2>Dialog Title</h2>
    <p>Dialog content.</p>
    <button class="btn-primary">Confirm</button>
    <button class="btn-ghost">Cancel</button>
  </div>
</div>
```

### Table

```css
.table { width: 100%; border-collapse: collapse; }
.table th {
  text-align: left;
  padding: 8px 10px;
  font-weight: 500;
  font-size: 12px;
  color: #999999;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  border-bottom: 1px solid #3d3d3d;
}
.table td {
  padding: 10px;
  border-bottom: 1px solid #3d3d3d;
}
```

```html
<table class="table">
  <thead><tr><th>Name</th><th>Status</th><th>Date</th></tr></thead>
  <tbody>
    <tr><td>Item One</td><td>Active</td><td>Jan 1</td></tr>
    <tr><td>Item Two</td><td>Pending</td><td>Jan 2</td></tr>
  </tbody>
</table>
```

### Navigation

```css
.nav {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 16px;
  border-bottom: 1px solid #3d3d3d;
}
.nav-link {
  color: #999999;
  padding: 8px 10px;
  border-radius: 10px;
  transition: color 150ms;
}
.nav-link:hover { color: #ffffff; }
.nav-link.active { color: #ff8918; }
```

```html
<nav class="nav">
  <a href="/" class="nav-link active">Home</a>
  <a href="/about" class="nav-link">About</a>
  <a href="/pricing" class="nav-link">Pricing</a>
  <button class="btn-primary" style="margin-left: auto">Get Started</button>
</nav>
```

### Extracted Components

These components were found in the codebase:

**AgentActivitySidebar** (`components/AgentActivitySidebar.tsx`)
- Variants: `canvas`, `start`, `activity`, `builder`, `preview`, `scheduled`, `deals`, `settings`, `html`, `code`, `file`, `data`, `markdown`, `url`, `image`, `draft`, `tasks`, `workflows`, `twitter`, `LinkedIn`, `pdf`, `free`, `agent`, `end`, `Agent`, `brain`, `automations`, `Builder`, `Unknown`, `Untitled`, `manual`
- Props: `dispatchedAgent`, `name`, `trigger_type`, `action_type`
- Styles: `bg-[#1a1a1a]`, `rounded-xl`, `p-2.5`, `text-[rgba(255,255,255,0.45)]`

**AgentCard** (`components/AgentCard.tsx`)
- Props: `agent`
- Styles: `bg-[rgba(218,78,36,0.1)]`, `border`, `p-5`, `text-[#DA4E24]`

**AgreementPDFViewer** (`components/AgreementPDFViewer.tsx`)
- Props: `url`, `fileName`, `className`, `maxHeight`
- Styles: `bg-[rgba(255,255,255,0.03)]`, `border-b`, `px-3`, `text-[rgba(255,255,255,0.5)]`, `shadow-xl`

**ApprovalQueue** (`components/ApprovalQueue.tsx`)
- Props: `action`
- Styles: `bg-[rgba(255,69,58,0.1)]`, `border`, `px-4`, `text-[rgba(255,255,255,0.3)]`

**BlueprintCard** (`components/BlueprintCard.tsx`)
- Styles: `bg-[rgba(255,255,255,0.02)]`, `border`, `p-5`, `text-sm`

**BlueprintEditor** (`components/BlueprintEditor.tsx`)
- Variants: `create`, `identity`, `behavior`, `tools`, `knowledge`, `output`, `edit`, `variables`, `none`
- Props: `initial`, `mode`
- Styles: `bg-[rgba(255,69,58,0.1)]`, `border`, `px-5`, `text-sm`

**BrainDocumentViewer** (`components/BrainDocumentViewer.tsx`)
- Variants: `draft`, `pending`, `signed`, `completed`, `all`, `expired`
- Props: `documents`, `onUpload`, `files`, `onDelete`, `docId`, `onView`
- Styles: `bg-[rgba(255,255,255,0.04)]`, `border-b`, `gap-2`, `text-[rgba(255,255,255,0.3)]`, `backdrop-blur-sm`

**BrainFileUpload** (`components/BrainFileUpload.tsx`)
- Variants: `name`, `size`, `type`, `asc`, `grid`, `File`, `date`, `desc`, `list`
- Props: `files`, `onUpload`, `onDelete`, `fileId`, `onDownload`, `file`
- Styles: `bg-[rgba(255,255,255,0.04)]`, `border-b`, `gap-2`, `text-[rgba(255,255,255,0.3)]`, `backdrop-blur-sm`

**BrainGraph** (`components/BrainGraph.tsx`)
- Variants: `draft`, `pending`, `signed`, `completed`, `all`, `notes`, `files`, `memories`, `newNote`, `draw`, `expired`, `documents`, `ULTRON`, `Untitled`
- Props: `id`, `name`, `email`, `signed`, `token`
- Styles: `bg-[#252525]`, `rounded-xl`, `p-5`, `text-[10px]`, `opacity-0`

**BrandInlineText** (`components/BrandInlineText.tsx`)
- Styles: `rounded-sm`, `mx-[3px]`

## Animation & Motion

This project uses **expressive motion**. Animations are part of the design language.

### Framer Motion

```tsx
// Standard enter animation
<motion.div
  initial={{ opacity: 0, y: 8 }}
  animate={{ opacity: 1, y: 0 }}
  transition={{ duration: 0.3, ease: "easeOut" }}
/>

// List stagger
const container = { hidden: {}, show: { transition: { staggerChildren: 0.05 } } }
const item = { hidden: { opacity: 0, y: 8 }, show: { opacity: 1, y: 0 } }
```

### CSS Animations

- `pulse-glow`
- `tabMenuIn`
- `tabFadeIn`
- `animate-pulse`
- `animate-spin`

### Motion Tokens

- **Duration scale:** `200ms`
- **Easing functions:** `ease`
- **Animated properties:** `border-color`

### Motion Guidelines

- **Duration:** Use values from the duration scale above. Short (200ms) for micro-interactions, long (200ms) for page transitions
- **Easing:** Use `ease` as the default easing curve
- **Direction:** Elements enter from bottom/right, exit to top/left
- **Reduced motion:** Always respect `prefers-reduced-motion` — disable animations when set

## Depth & Elevation

### Shadow Tokens

- Raised (cards, buttons): `0 0 0 3px rgba(218,78,36,0.1)`
- Floating (dropdowns, popovers): `0 0 20px rgba(218,78,36,0.15)`
- Floating (dropdowns, popovers): `0 0 20px rgba(255,255,255,0.05)`
- Overlay (modals, dialogs): `0 0 24px rgba(218,78,36,0.25)`

## Anti-Patterns (Never Do)

- **No zebra striping** — tables and lists use borders for separation
- **No invented colors** — every hex value must come from the palette above
- **No arbitrary spacing** — every dimension is a multiple of 4px
- **No extra fonts** — only IBM Plex Sans and Season Sans are allowed
- **No arbitrary border-radius** — use the scale: 2px, 4px, 6px, 8px, 10px, 12px, 16px, 20px
- **No opacity for disabled states** — use muted colors instead
- **No pill shapes** — this design doesn't use rounded-full / 9999px radius

## Workflow

1. **Read** `references/DESIGN.md` before writing any UI code
2. **Pick colors** from the Color System section — never invent new ones
3. **Set typography** — IBM Plex Sans, Season Sans only, using the type scale
4. **Build layout** on the 4px grid — check every margin, padding, gap
5. **Match components** to patterns above before creating new ones
6. **Apply elevation** — use shadow tokens
7. **Validate** — every value traces back to a design token. No magic numbers.

## Brand Spec

- **Brand color:** `#ff8918`
- **Brand typeface:** IBM Plex Sans

## Quick Reference

```
Background:     #0a0a0a
Surface:        #1a1a1a
Text:           #ffffff / #999999
Accent:         #ff8918
Border:         #3d3d3d
Font:           IBM Plex Sans
Spacing:        4px grid
Radius:         10px
Components:     193 detected
```

## When to Trigger

Activate this skill when:
- Creating new components, pages, or visual elements for src
- Writing CSS, Tailwind classes, styled-components, or inline styles
- Building page layouts, templates, or responsive designs
- Reviewing UI code for design consistency
- The user mentions "src" design, style, UI, or theme
- Generating mockups, wireframes, or visual prototypes

---

# Full Reference Files

> Every output file is embedded below. Claude has full design system context from /skills alone.

## Design System Tokens (DESIGN.md)

# src DESIGN.md

> Auto-generated design system — reverse-engineered via static analysis by skillui.
> Frameworks: None detected
> Colors: 14 · Fonts: 2 · Components: 193
> Icon library: not detected · State: not detected
> Primary theme: dark · Dark mode toggle: no · Motion: expressive

---

## 1. Visual Theme & Atmosphere

This is a **dark-themed** interface with a warm tone. Depth is expressed through layered shadows and subtle surface color variation. Typography pairs **Season Sans** for display/headings with **IBM Plex Sans** for body text, creating clear visual hierarchy through type contrast. Spacing follows a **4px base grid** (compact density), with scale: 2, 4, 8, 10, 14, 16, 18, 20px. The palette is predominantly monochromatic with **#ff8918** as the single accent color — used sparingly for interactive elements and emphasis. Motion is expressive — spring physics, layout animations, and staggered reveals are part of the visual language.

---

## 2. Color Palette & Roles

| Token | Hex | Role | Use |
|---|---|---|---|
| background | `#0a0a0a` | background | Page background, darkest surface |
| surface | `#1a1a1a` | surface | Card and panel backgrounds |
| landing-bg-card | `#232323` | surface | Card and panel backgrounds |
| text-primary | `#ffffff` | text-primary | Headings and body text |
| landing-text-muted | `#999999` | text-muted | Captions, placeholders, secondary info |
| landing-text-secondary | `#666666` | text-muted | Captions, placeholders, secondary info |
| landing-border-strong | `#3d3d3d` | border | Dividers, card borders, outlines |
| accent | `#ff8918` | accent | CTAs, links, focus rings, active states |
| danger | `#da4e24` | danger | Error states, destructive actions |
| unknown | `#e8622c` | unknown | Palette color |
| unknown | `#a22904` | unknown | Palette color |
| unknown | `#000000` | unknown | Palette color |
| landing-border-light | `#e5e5e5` | unknown | Palette color |
| landing-border-subtle | `#d4d4d4` | unknown | Palette color |

### CSS Variable Tokens

```css
--landing-bg-card: #232323;
--landing-border: #2a2a2a;
--landing-border-light: #e5e5e5;
--landing-border-strong: #3d3d3d;
--landing-border-subtle: #d4d4d4;
--landing-text-muted: #999999;
--landing-text-secondary: #666666;
```


---

## 3. Typography Rules

**Font Stack:**
- **IBM Plex Sans** — Heading 1, Heading 2, Heading 3
- **Season Sans** — Body, Caption

**Font Sources:**

```css
@font-face {
  font-family: "IBM Plex Sans";
  src: url("fonts/IBMPlexSans-SemiBold.ttf") format("truetype");
  font-weight: 600;
}
@font-face {
  font-family: "IBM Plex Sans";
  src: url("fonts/IBMPlexSans-Bold.ttf") format("truetype");
  font-weight: 700;
}
@font-face {
  font-family: "IBM Plex Sans";
  src: url("fonts/IBMPlexSans-Regular.ttf") format("truetype");
  font-weight: 400;
}
```

| Role | Font | Size | Weight |
|---|---|---|---|
| Heading 1 | IBM Plex Sans | 48px / 3rem | 700 |
| Heading 2 | IBM Plex Sans | 32px / 2rem | 600 |
| Heading 3 | IBM Plex Sans | 24px / 1.5rem | 600 |
| Body | Season Sans | 16px / 1rem | 400 |
| Caption | Season Sans | 12px / 0.75rem | 400 |

**Typographic Rules:**
- Limit to 2 font families max per screen
- Use **IBM Plex Sans** for body/UI text, **Season Sans** for display/headings
- Maintain consistent hierarchy: no more than 3-4 font sizes per screen
- Headings use bold (600-700), body uses regular (400)
- Line height: 1.5 for body text, 1.2 for headings
- Use color and opacity for secondary hierarchy, not additional font sizes


---

## 4. Component Stylings

### Layout (128)

**AgentCard** — `components/AgentCard.tsx`
- Props: `agent`
- Key Styles: `rounded-xl`, `border-[rgba(255,255,255,0.08)]`, `bg-[rgba(218,78,36,0.1)]`, `p-5`, `text-sm`, `font-heading`, `hover:border-[rgba(255,255,255,0.12)]`
- Animation: tw-animate-pulse-glow, tw-transitions: transition-colors, transition-all

```tsx
<div className="border border-[rgba(255,255,255,0.08
```

**AgreementPDFViewer** — `components/AgreementPDFViewer.tsx`
- Props: `url`, `fileName`, `className`, `maxHeight`
- Key Styles: `rounded-md`, `border-[rgba(255,255,255,0.08)]`, `bg-[rgba(255,255,255,0.03)]`, `px-3`, `font-mono`, `shadow-xl`, `hover:text-white`
- Animation: tw-animate-spin, tw-transitions: transition-colors
- State: useState, useRef

**ApprovalQueue** — `components/ApprovalQueue.tsx`
- Props: `action`
- Key Styles: `rounded-xl`, `border-[rgba(255,69,58,0.2)]`, `bg-[rgba(255,69,58,0.1)]`, `px-4`, `text-sm`, `font-heading`
- Animation: tw-animate-spin
- State: useState

```tsx
<div className="flex items-center justify-center min-h-[300px]">
        <Loader2 className="w-6 h-6 animate-spin text-[rgba(255,255,255,0.3
```

**BrainDocumentViewer** — `components/BrainDocumentViewer.tsx`
- Variants: `draft`, `pending`, `signed`, `completed`, `all`, `expired`
- Props: `documents`, `onUpload`, `files`, `onDelete`, `docId`, `onView`, `doc`, `onUpdateDocument` (+4 more)
- Key Styles: `rounded-lg`, `border-[rgba(255,255,255,0.07)]`, `bg-[rgba(255,255,255,0.04)]`, `gap-2`, `font-medium`, `backdrop-blur-sm`, `focus:outline-none`
- Animation: tw-animate-spin, tw-transitions: transition-all, transition-colors, hover-transforms
- State: useState, useRef

```tsx
<div className={`flex flex-col h-full ${className}`}>
      {/* Hidden file input (PDF only
```

**BrainFileUpload** — `components/BrainFileUpload.tsx`
- Variants: `name`, `size`, `type`, `asc`, `grid`, `File`, `date`, `desc`, `list`
- Props: `files`, `onUpload`, `onDelete`, `fileId`, `onDownload`, `file`, `onPreview`, `uploading` (+1 more)
- Key Styles: `rounded-lg`, `border-[rgba(255,255,255,0.07)]`, `bg-[rgba(255,255,255,0.04)]`, `gap-2`, `font-medium`, `backdrop-blur-sm`, `focus:outline-none`
- Animation: tw-animate-spin, tw-transitions: transition-all, transition-colors, hover-transforms
- State: useState, useRef

```tsx
<div className={`flex flex-col h-full ${className}`}>
      {/* Hidden file input */}
      <input ref={fileInputRef} type="file" className="hidden" onChange={handleFileInput} multiple />

      {/* ── Toolbar ── */}
      <div className="flex items-center gap-2 px-4 py-2.5 border-b border-[rgba(255,255,255,0.07
```

**BrainGraph** — `components/BrainGraph.tsx`
- Variants: `draft`, `pending`, `signed`, `completed`, `all`, `notes`, `files`, `memories`, `newNote`, `draw`, `expired`, `documents`, `ULTRON`, `Untitled`
- Props: `id`, `name`, `email`, `signed`, `token`
- Key Styles: `rounded-xl`, `border-[rgba(255,255,255,0.1)]`, `bg-[#252525]`, `p-5`, `font-heading`, `opacity-0`, `cursor-pointer`
- Animation: tw-animate-spin, tw-transitions: transition-all, transition-opacity, transition-colors, transition-transform, hover-transforms
- State: useState, useRef

**BrandInlineText** — `components/BrandInlineText.tsx`
- Key Styles: `rounded-sm`, `mx-[3px]`
- State: useState

```tsx
<img
      src={src}
      alt={alt}
      width={13}
      height={13}
      className="inline-block mx-[3px] rounded-sm flex-shrink-0"
      style={{ width: 13, height: 13, verticalAlign: "-1px" }}
      onError={(
```

**ClientVariableEditor** — `components/ClientVariableEditor.tsx`
- Props: `variables`, `onChange`
- Key Styles: `rounded-lg`, `border-[rgba(255,255,255,0.08)]`, `space-y-3`, `text-xs`, `hover:bg-[rgba(255,69,58,0.1)]`
- Animation: tw-transitions: transition-colors

```tsx
<div className="space-y-3">
      {variables.map((variable, i
```

*...and 120 more layout components.*

### Navigation (22)

**AgentActivitySidebar** — `components/AgentActivitySidebar.tsx`
- Variants: `canvas`, `start`, `activity`, `builder`, `preview`, `scheduled`, `deals`, `settings`, `html`, `code`, `file`, `data`, `markdown`, `url`, `image`, `draft`, `tasks`, `workflows`, `twitter`, `LinkedIn`, `pdf`, `free`, `agent`, `end`, `Agent`, `brain`, `automations`, `Builder`, `Unknown`, `Untitled`, `manual`
- Props: `dispatchedAgent`, `name`, `trigger_type`, `action_type`
- Key Styles: `rounded-xl`, `border-[rgba(255,255,255,0.05)]`, `bg-[#1a1a1a]`, `p-2.5`, `text-sm`, `font-heading`, `hover:bg-[rgba(255,255,255,0.02)]`
- Animation: tw-animate-pulse, tw-animate-spin, tw-transitions: transition-colors, transition-all
- State: useState, useRef

**BlueprintCard** — `components/BlueprintCard.tsx`
- Key Styles: `rounded-xl`, `border-[rgba(255,255,255,0.08)]`, `bg-[rgba(255,255,255,0.02)]`, `p-5`, `text-sm`, `font-heading`, `hover:border-[rgba(255,255,255,0.15)]`
- Animation: tw-transitions: transition-all, duration-200, transition-colors, hover-transforms

```tsx
<Link
      href={`/dashboard/blueprints/${blueprint.id}`}
      className="group block border border-[rgba(255,255,255,0.08
```

**BlueprintEditor** — `components/BlueprintEditor.tsx`
- Variants: `create`, `identity`, `behavior`, `tools`, `knowledge`, `output`, `edit`, `variables`, `none`
- Props: `initial`, `mode`
- Key Styles: `rounded-xl`, `border-[rgba(255,255,255,0.08)]`, `bg-[rgba(255,69,58,0.1)]`, `px-5`, `text-sm`, `font-heading`, `hover:bg-[rgba(255,255,255,0.02)]`
- Animation: tw-animate-spin, tw-transitions: transition-colors, transition-all
- State: useState

```tsx
<div className="border border-[rgba(255,255,255,0.08
```

**BuilderCanvas** — `components/BuilderCanvas.tsx`
- Props: `code`, `title`, `onClose`
- Key Styles: `rounded-md`, `border-[rgba(255,255,255,0.06)]`, `bg-[#111]`, `gap-2`, `text-xs`, `font-medium`, `hover:text-white`
- Animation: tw-transitions: transition-colors
- State: useState, useRef

```tsx
<div className="flex flex-col h-full bg-[#111]">
      {/* ─── Top bar: title + export buttons ─── */}
      <div className="flex items-center gap-2 px-4 py-2.5 border-b border-[rgba(255,255,255,0.06
```

**ChannelCard** — `components/ChannelCard.tsx`
- Props: `channel`, `name`, `description`, `icon`, `connected`, `channelUserId`, `workspaceCode`
- Key Styles: `rounded-xl`, `border-[rgba(255,255,255,0.06)]`, `bg-[rgba(255,255,255,0.04)]`, `gap-4`, `text-sm`, `font-heading`, `hover:text-white`
- Animation: tw-transitions: transition-colors, transition-all
- State: useState

```tsx
<div className={cn(
      "border rounded-xl p-5 transition-colors",
      connected ? "border-[rgba(255,255,255,0.12
```

**DealPipeline** — `components/DealPipeline.tsx`
- Variants: `Client`, `deal`, `Deal`, `Subscription`, `Failed`, `Unknown`
- Props: `deals`, `onUpdate`
- Key Styles: `rounded-xl`, `border-[rgba(255,255,255,0.06)]`, `bg-[rgba(255,255,255,0.02)]`, `gap-2`, `text-xs`, `font-heading`, `opacity-0`, `group-hover:opacity-100`
- Animation: tw-animate-spin, tw-transitions: transition-colors, transition-all, hover-transforms
- State: useState, useRef

```tsx
<>
      <div className="flex gap-2 overflow-x-auto pb-2">
        {stageOrder.map((stage
```

**DeploymentCard** — `components/DeploymentCard.tsx`
- Key Styles: `rounded-xl`, `border-[rgba(255,255,255,0.08)]`, `bg-[rgba(255,255,255,0.02)]`, `p-5`, `text-sm`, `font-heading`, `hover:border-[rgba(255,255,255,0.15)]`
- Animation: tw-transitions: transition-all, duration-200, transition-colors, hover-transforms

```tsx
<Link
      href={`/dashboard/deployments/${deployment.id}`}
      className="group block border border-[rgba(255,255,255,0.08
```

**MobileBlocker** — `components/MobileBlocker.tsx`
- Key Styles: `rounded-full`, `border-[#1a1a1a]`, `bg-[#0A0A0A]`, `pb-[10vh]`, `text-sm`, `font-semibold`, `hover:bg-white/90`
- Animation: tw-transitions: transition-colors
- State: useState

*...and 14 more navigation components.*

### Data Display (14)

**LeadsTable** — `components/LeadsTable.tsx`
- Variants: `name`, `company`, `score`, `status`, `asc`, `all`, `created_at`, `desc`, `Unknown`
- Props: `leads`
- Key Styles: `rounded-lg`, `border-l`, `bg-surface`, `gap-3`, `text-xs`, `font-medium`, `opacity-20`, `cursor-pointer`
- Animation: tw-transitions: transition-colors, transition-all
- State: useState

```tsx
<>
      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <div className="flex items-center gap-1 p-1 bg-surface rounded-lg border border-border">
          {statuses.map((s
```

**Chart** — `components/canvas/Chart.tsx`
- Variants: `line`, `bar`, `pie`
- Props: `type`, `title`, `data`, `xKey`, `yKey`, `colors`, `insights`, `recommendations`
- Key Styles: `rounded-full`, `space-y-4`, `text-sm`, `font-bold`
- Animation: framer-motion, transition: {duration: 0.35, ease: "easeOut"}, animate: {opacity: 1, x: 0}

```tsx
<ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data}>
        <defs>
          <linearGradient id="lineGradient" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={colors[0]} stopOpacity={0.15} />
            <stop offset="100%" stopColor={colors[0]} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid
          strokeDasharray="3 3"
          stroke="rgba(255,255,255,0.03
```

**ComparisonTable** — `components/canvas/ComparisonTable.tsx`
- Props: `entities`, `insights`, `recommendations`
- Key Styles: `rounded-xl`, `border-collapse`, `bg-white/[0.04]`, `gap-2.5`, `text-sm`, `font-semibold`, `opacity-0`, `group-hover:opacity-100`
- Animation: framer-motion, transition: {duration: 0.5, ease: "easeOut", delay}, animate: {width: `${pct}
- State: useState

```tsx
<div className="flex flex-col items-center gap-2.5 px-2">
      {logo && !imgFailed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={logo}
          alt={entity.name}
          className="h-10 w-10 rounded-xl object-contain"
          onError={(
```

**DataTable** — `components/canvas/DataTable.tsx`
- Variants: `text`, `number`, `percentage`, `currency`
- Props: `title`, `columns`, `rows`, `totals`, `highlights`, `row`, `color`, `insights` (+1 more)
- Key Styles: `rounded-full`, `border-collapse`, `bg-white/[0.04]`, `py-10`, `text-xs`, `font-bold`, `hover:bg-white/[0.05]`
- Animation: framer-motion, transition: {duration: 0.4}, animate: {opacity: 1, y: 0}

```tsx
<div className="w-full">
      {/* Header */}
      <h2 className={cn("mb-5", text.title
```

**MetricsDashboard** — `components/canvas/MetricsDashboard.tsx`
- Variants: `up`, `down`, `good`, `warning`, `completed`, `active`, `line`, `bar`, `flat`, `critical`, `upcoming`, `area`
- Props: `title`, `period`, `kpis`, `stages`, `chart`, `breakdown`, `insights`, `recommendations`
- Key Styles: `rounded-full`, `border-2`, `bg-white/[0.04]`, `mt-2`, `font-semibold`
- Animation: framer-motion, transition: {duration: 0.3, delay: index * 0.06}, animate: {opacity: 1, y: 0}

```tsx
<motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: index * 0.06 }}
      className={cn(
        tpl.cardHover,
        "border-l-2 p-4",
        statusBorder(kpi.status
```

**PositioningMap** — `components/canvas/PositioningMap.tsx`
- Props: `title`, `anchors`, `recommendation`, `insights`, `recommendations`
- Key Styles: `border-collapse`, `gap-2.5`, `text-xs`, `font-heading`, `opacity-60`
- Animation: framer-motion, transition: {duration: 0.35,
                  ease: "easeOut",
                  delay: rowIdx * 0.04,}, animate: {opacity: 1, y: 0}

```tsx
<div className="w-full">
      {/* ---- Header ---- */}
      <div className="flex items-center gap-2.5 mb-5">
        <div className={cn(tpl.iconBox
```

**Timeline** — `components/canvas/Timeline.tsx`
- Props: `events`, `insights`, `recommendations`
- Key Styles: `rounded-full`, `bg-gradient-to-b`, `mb-5`, `text-sm`, `font-semibold`, `blur-md`, `group-hover:opacity-40`
- Animation: framer-motion, transition: {delay: i * 0.08,
                  duration: 0.35,
                  ease: "easeOut",}, animate: {opacity: 1, x: 0}

```tsx
<div className="w-full">
      {/* Summary header */}
      <div className="flex items-center justify-between mb-5">
        <div className="flex items-center gap-2.5">
          <div className={cn("w-8 h-8 rounded-lg flex items-center justify-center", brand.iconBox
```

**MediaLibrary** — `components/content/MediaLibrary.tsx`
- Variants: `grid`, `image`, `list`
- Props: `items`, `onUpload`, `file`, `onDelete`, `id`, `selectable`, `onSelect`, `item`
- Key Styles: `rounded-lg`, `border-[rgba(255,255,255,0.08)]`, `bg-white/[0.03]`, `space-y-4`, `text-sm`, `font-medium`, `opacity-0`, `focus:border-[#DA4E24]/50`
- Animation: tw-transitions: transition-all, transition-opacity, transition-colors, hover-transforms
- State: useState, useRef

```tsx
item.file_name.toLowerCase(
```

*...and 6 more data display components.*

### Data Input (6)

**ChatInterface** — `components/ChatInterface.tsx`
- Variants: `user`, `none`, `api_key`, `business`, `icp`, `tone`, `industry`, `intro`, `steps`, `output`, `free`, `idle`, `saving`, `saved`, `duplicate`, `skipped`, `SIGNED_IN`, `INITIAL_SESSION`, `gmail`, `Enter`, `assistant`, `oauth`, `strategy`, `done`, `max`, `error`, `draft`, `start`, `Builder`, `Lead`, `Post`, `Prospect`, `Connect`
- Props: `conversationId`, `department`, `onConversationCreated`, `id`, `onDepartmentChange`, `onAgentDispatched`, `agentTab`, `onEmptyStateChange` (+2 more)
- Key Styles: `rounded-full`, `border-[rgba(255,255,255,0.1)]`, `bg-white`, `mt-0.5`, `text-xs`, `font-semibold`, `backdrop-blur-sm`, `hover:text-white`
- Animation: framer-motion, tw-animate-pulse, tw-animate-spin
- State: useState, useRef

```tsx
<div className="fixed inset-0 z-[100] flex items-center justify-center">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-2xl mx-4 bg-[#1a1a1a] border border-[rgba(255,255,255,0.1
```

**OutputForm** — `components/OutputForm.tsx`
- Props: `deploymentId`, `onCreated`
- Key Styles: `rounded-lg`, `border-dashed`, `bg-[rgba(255,255,255,0.02)]`, `gap-2`, `text-xs`, `font-medium`, `hover:border-[rgba(255,255,255,0.25)]`
- Animation: tw-animate-spin, tw-transitions: transition-all, transition-colors
- State: useState

```tsx
<button
        onClick={(
```

**TemplatePicker** — `components/TemplatePicker.tsx`
- Variants: `single_select`, `multi_select`, `text_input`
- Key Styles: `rounded-full`, `border-white/10`, `bg-white`, `mb-2`, `text-xs`, `font-medium`, `focus:border-white/30`
- Animation: tw-transitions: transition-all, transition-colors
- State: useState

```tsx
<div>
      <label className="text-xs font-medium text-white/60 mb-2 block">
        {variable.label}
      </label>
      <div className="space-y-1.5">
        {options.map((option
```

**TaskCreator** — `components/mission-control/TaskCreator.tsx`
- Variants: `P0`, `P1`, `P2`
- Props: `agents`, `onTaskCreated`, `task`
- Key Styles: `rounded-xl`, `border-[rgba(255,255,255,0.08)]`, `bg-[#0A0A0A]`, `p-4`, `text-sm`, `font-heading`, `hover:underline`
- State: useState

```tsx
<div className="border border-[rgba(255,255,255,0.08
```

**Textarea** — `components/ui/textarea.tsx`
- Key Styles: `rounded-md`, `border-oklch(0.922`, `bg-oklch(1`, `px-3`, `text-base`, `disabled:cursor-not-allowed`
- State: forwardRef

```tsx
<textarea
      className={cn(
        "flex min-h-[80px] w-full rounded-md border border-oklch(0.922 0 0
```

**DealClosing** — `app/deal/components/deal-closing.tsx`
- Variants: `idle`, `input`, `sent`
- Props: `full_name`, `email`, `tier`
- Key Styles: `rounded-full`, `border-white/[0.08]`, `bg-[#0a0a0a]`, `mx-auto`, `font-season`, `hover:border-white/30`
- Animation: tw-transitions: transition-all, duration-1000, transition-colors
- State: useState, useRef

### Feedback (3)

**Loading** — `app/dashboard/agents/loading.tsx`
- Key Styles: `rounded-full`, `border-2`
- Animation: tw-animate-spin

```tsx
<div className="flex-1 flex items-center justify-center min-h-[60vh]">
      <div className="w-5 h-5 border-2 border-[rgba(255,255,255,0.2
```

**Loading** — `app/dashboard/loading.tsx`
- Key Styles: `rounded-full`, `border-2`
- Animation: tw-animate-spin

```tsx
<div className="flex-1 flex items-center justify-center min-h-[60vh]">
      <div className="w-5 h-5 border-2 border-[rgba(255,255,255,0.2
```

**Loading** — `app/dashboard/settings/loading.tsx`
- Key Styles: `rounded-full`, `border-2`
- Animation: tw-animate-spin

```tsx
<div className="flex-1 flex items-center justify-center min-h-[60vh]">
      <div className="w-5 h-5 border-2 border-[rgba(255,255,255,0.2
```

### Overlay (7)

**ClaudeCodeMessage** — `components/ClaudeCodeMessage.tsx`
- Variants: `start`, `running`, `object`, `TodoWrite`, `pdf`, `end`, `complete`
- Props: `content`, `toolActivity`, `isStreaming`, `messageId`, `createdAt`, `kind`
- Key Styles: `rounded-md`, `border-l`, `bg-white/[0.06]`, `gap-0.5`, `font-mono`, `select-none`
- Animation: framer-motion, transition: {duration: 0.2, ease: "easeInOut"}, animate-presence
- State: useState, useRef, memo

```tsx
<div className="flex flex-col gap-0.5">
      <div className="flex items-center gap-1.5 pl-5">
        <span className="text-white/35 text-[13px] leading-[22px] select-none">
          └
        </span>
        <span className="font-mono text-[12px] leading-[22px] text-white/80">
          {displayName}
        </span>
        {inputLabel && (
          <>
            <span className="text-white/25 text-[12px]">·</span>
            <span className="font-mono text-[11px] leading-[22px] text-white/55 truncate max-w-[300px]">
```

**ContentCalendar** — `components/canvas/ContentCalendar.tsx`
- Variants: `linkedin`, `twitter`, `instagram`, `draft`, `scheduled`, `blog`, `published`
- Props: `week_start`, `days`, `insights`, `recommendations`
- Key Styles: `rounded-lg`, `border-white/[0.04]`, `bg-white/[0.04]`, `gap-4`, `text-sm`, `font-medium`, `opacity-50`, `group-hover:text-white`
- Animation: framer-motion, transition: {delay: index * 0.03, duration: 0.3}, animate-presence
- State: useState

```tsx
<motion.div
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.03, duration: 0.3 }}
      onClick={toggle}
      className={cn(
        "group rounded-xl border p-4",
        surface.subtle.border,
        "bg-gradient-to-r from-white/[0.02] to-transparent",
        hasDetails ? "cursor-pointer" : "cursor-default",
        hoverCard,
```

**SequenceBuilder** — `components/canvas/SequenceBuilder.tsx`
- Variants: `draft`, `active`, `sent`
- Props: `sequence_name`, `steps`, `insights`, `recommendations`
- Key Styles: `rounded-lg`, `bg-gradient-to-r`, `space-y-5`, `text-sm`, `font-semibold`, `group-hover:text-white`
- Animation: framer-motion, transition: {delay: i * 0.08,
                  duration: 0.35,
                  ease: "easeOut",}, animate-presence
- State: useState

```tsx
<div className="w-full space-y-5">
      {/* Summary header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div
            className={cn(
              "w-8 h-8 rounded-lg flex items-center justify-center",
              brand.iconBox,
```

**AppleCardsCarousel** — `components/ui/apple-cards-carousel.tsx`
- Props: `items`, `initialScroll`
- Key Styles: `rounded-full`, `border-white/[0.08]`, `bg-gradient-to-r`, `py-2`, `font-bold`, `backdrop-blur-sm`, `pointer-events-none`
- Animation: framer-motion, transition: {type: "spring",
                  stiffness: 280,
                  damping: 28,
                  delay: 0.08 * index,}, animate-presence
- State: useState, useContext, useRef

**Dialog** — `components/ui/dialog.tsx`
- Key Styles: `rounded-sm`, `border-oklch(0.922`, `bg-black/80`, `space-y-1.5`, `text-lg`, `font-semibold`, `opacity-70`, `hover:opacity-100`
- Animation: tw-animate-in, tw-animate-out, tw-transitions: duration-200, transition-opacity
- State: forwardRef

```tsx
<DialogPrimitive.Overlay
    ref={ref}
    className={cn(
      "fixed inset-0 z-50 bg-black/80 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
      className
```

**AuditLogPreview** — `app/(home)/components/enterprise/components/audit-log-preview.tsx`
- Variants: `id`, `insertedAt`
- Props: `entry`, `index`
- Key Styles: `rounded-full`, `border-[var(--landing-border)]`, `bg-[var(--landing-bg)]`, `gap-3`, `font-[500]`, `hover:bg-[#212121]`
- Animation: framer-motion, transition: {layout: { type: 'tween', duration: 0.32, ease: [0.25, 0.46, 0.45, 0.94]}, animate-presence
- State: useState, useRef

```tsx
<div className='group relative overflow-hidden border-[var(--landing-border
```

**Features** — `app/(home)/components/features/features.tsx`
- Props: `scrollYProgress`, `charIndex`, `children`
- Key Styles: `rounded-full`, `border-[#E8E8E8]`, `bg-[#DEDEDE]`, `gap-3`, `font-season`, `shadow-sm`
- Animation: framer-motion, transition: {type: 'spring', stiffness: 400, damping: 30}, animate-presence
- State: useState, useRef

```tsx
<div
      aria-hidden='true'
      className={`h-full shrink-0 bg-[var(--landing-bg-section
```

### Typography (2)

**MarkdownContent** — `components/MarkdownContent.tsx`
- Variants: `string`
- Props: `children`
- Key Styles: `rounded-sm`, `border-[rgba(255,255,255,0.06)]`, `bg-[rgba(255,255,255,0.06)]`, `mx-[3px]`, `text-sm`, `font-mono`, `opacity-0`, `hover:text-[rgba(255,255,255,0.7)]`
- Animation: tw-transitions: transition-all
- State: useState, memo

```tsx
props: P
```

**TextCards** — `components/canvas/TextCards.tsx`
- Variants: `grid`, `list`, `thread`
- Props: `title`, `cards`, `layout`, `insights`, `recommendations`
- Key Styles: `rounded-full`, `border-l`, `mt-auto`, `text-xs`, `font-semibold`
- Animation: framer-motion, transition: {duration: 0.3, delay: index * 0.05}, animate: {opacity: 1, y: 0, scale: 1}

```tsx
<>
      {/* Category tag */}
      {card.category && (
        <span
          className={cn(tpl.badge, "self-start font-body"
```

### Media (2)

**Carousel** — `components/canvas/Carousel.tsx`
- Variants: `do`, `title`, `do_dont`, `text`, `list`, `quote`, `light`, `dont`, `cta`, `dark`
- Props: `title`, `slides`, `style`, `branding`, `name`, `handle`, `x`, `opacity`
- Key Styles: `rounded-full`, `px-8`, `text-sm`, `font-bold`
- Animation: motion-variant: variants={slideVariants}, framer-motion, transition: {duration: 0.3, ease: "easeInOut"}
- State: useState

```tsx
<div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
      <h3 className={cn("text-2xl font-bold leading-tight", theme.text
```

**Icons** — `components/emcn/icons.tsx`
- Props: `className`

```tsx
<svg
      xmlns='http://www.w3.org/2000/svg'
      viewBox='0 0 24 24'
      fill='none'
      stroke='currentColor'
      strokeWidth='2'
      strokeLinecap='round'
      strokeLinejoin='round'
      className={className}
      {...props}
    >
      <polyline points='6 9 12 15 18 9' />
```

### Other (9)

**AuthPageBackground** — `components/AuthPageBackground.tsx`

```tsx
<div className="absolute inset-0">
      <UltronHeroCanvas />
    </div>
```

**DealsModal** — `components/DealsModal.tsx`

**ParticleBackground** — `components/ParticleBackground.tsx`
- Variants: `blue`, `back`, `orange`, `front`
- Props: `x`, `y`
- State: useRef

**NumberTicker** — `components/canvas/shared/NumberTicker.tsx`
- Props: `value`, `duration`, `delay`, `decimals`, `className`, `style`, `format`, `n`
- Animation: framer-motion

**UltronHeroCanvas** — `components/landing/UltronHeroCanvas.tsx`
- Variants: `word`, `heading`
- Props: `titleLines`, `titleMode`
- State: useRef

**ScrollArea** — `components/ui/scroll-area.tsx`
- Key Styles: `rounded-[inherit]`, `border-l`, `bg-oklch(0.922`, `p-[1px]`, `select-none`
- Animation: tw-transitions: transition-colors
- State: forwardRef

```tsx
<ScrollAreaPrimitive.Root
    ref={ref}
    className={cn("relative overflow-hidden", className
```

**AnimatedBlocks** — `app/(home)/components/hero/components/animated-blocks.tsx`
- Variants: `entering`, `visible`, `exiting`, `topRight`, `left`, `rightEdge`, `rightSide`, `hidden`, `topLeft`
- Props: `animState`, `topRight`, `left`, `rightEdge`, `rightSide`, `topLeft`
- Animation: motion-variant: variants={containerVariants}, motion-variant: variants={blockVariants}, framer-motion
- State: useState

```tsx
<motion.svg
      width={width}
      height={height}
      viewBox={viewBox}
      fill='none'
      xmlns='http://www.w3.org/2000/svg'
      className='h-auto w-full'
      initial='hidden'
      animate={toAnimateValue(animState
```

**StructuredData** — `app/(home)/components/structured-data.tsx`

```tsx
<script
      type='application/ld+json'
      dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData
```

*...and 1 more other components.*



---

## 5. Layout Principles

- **Base spacing unit:** 4px
- **Spacing scale:** 2, 4, 8, 10, 14, 16, 18, 20, 28
- **Border radius:** 2px, 4px, 6px, 8px, 10px, 12px, 16px, 20px
- **Grid usage:** `grid-cols-2`, `grid-cols-7`, `grid-cols-3`, `grid-cols-1`, `col-span-2`

**Spacing as Meaning:**
| Spacing | Use |
|---|---|
| 4-8px | Tight: related items within a group |
| 12-16px | Medium: between groups |
| 24-32px | Wide: between sections |
| 48px+ | Vast: major section breaks |


---

## 6. Depth & Elevation

### Raised — cards, buttons, interactive elements

- `0 0 0 3px rgba(218,78,36,0.1)`

### Floating — dropdowns, popovers, modals

- `0 0 20px rgba(218,78,36,0.15)`
- `0 0 20px rgba(255,255,255,0.05)`

### Overlay — full-screen overlays, top-level dialogs

- `0 0 24px rgba(218,78,36,0.25)`



---

## 7. Animation & Motion

This project uses **expressive motion**. Animations are an integral part of the experience.

### Framer Motion Patterns

```tsx
// Standard enter animation
<motion.div
  initial={{ opacity: 0, y: 8 }}
  animate={{ opacity: 1, y: 0 }}
  transition={{ duration: 0.3, ease: "easeOut" }}
/>

// List stagger
const container = {
  hidden: {},
  show: { transition: { staggerChildren: 0.05 } }
}
const item = {
  hidden: { opacity: 0, y: 8 },
  show: { opacity: 1, y: 0 }
}
```

### CSS Animations

- `@keyframes pulse-glow`
- `@keyframes tabMenuIn`
- `@keyframes tabFadeIn`
- `@keyframes animate-pulse`
- `@keyframes animate-spin`
- `@keyframes animate-pulse-glow`
- `@keyframes animate-tab-menu-in`
- `@keyframes animate-logo-spin`

### Animated Components

- **AgentActivitySidebar**: tw-animate-pulse, tw-animate-spin, tw-transitions: transition-colors, transition-all
- **AgentCard**: tw-animate-pulse-glow, tw-transitions: transition-colors, transition-all
- **AgreementPDFViewer**: tw-animate-spin, tw-transitions: transition-colors
- **ApprovalQueue**: tw-animate-spin
- **BlueprintCard**: tw-transitions: transition-all, duration-200, transition-colors, hover-transforms

### Motion Guidelines

- Duration: 150-300ms for micro-interactions, 300-500ms for page transitions
- Easing: `ease-out` for enters, `ease-in` for exits
- Always respect `prefers-reduced-motion`


---

## 8. Do's and Don'ts

### Do's

- Use `#ff8918` for interactive elements (buttons, links, focus rings)
- Use `#0a0a0a` as the primary page background
- Pair **IBM Plex Sans** (body) with **Season Sans** (display) — these are the only allowed fonts
- Follow the **4px** spacing grid for all margins, padding, and gaps
- Use the defined shadow tokens for elevation — see Section 6
- Use border-radius from the scale: 2px, 4px, 6px, 8px, 10px
- Reuse existing components from Section 4 before creating new ones

### Don'ts

- Don't introduce colors outside this palette — extend the design tokens first
- Don't introduce additional font families beyond IBM Plex Sans and Season Sans
- Don't use arbitrary spacing values — stick to multiples of 4px
- Don't create custom box-shadow values outside the system tokens
- Don't use arbitrary border-radius values — pick from the defined scale
- Don't duplicate component patterns — check Section 4 first


---

## 9. Responsive Behavior

No breakpoints detected. Consider adding responsive breakpoints to the design system.

---

## 10. Agent Prompt Guide

Use these as starting points when building new UI:

### Build a Card

```
Background: #1a1a1a
Border: 1px solid #3d3d3d
Radius: 10px
Padding: 16px
Font: IBM Plex Sans
Use shadow tokens from Section 6.
```

### Build a Button

```
Primary: bg #ff8918, text white
Ghost: bg transparent, border #3d3d3d
Padding: 8px 16px
Radius: 10px
Hover: opacity 0.9 or lighter shade
Focus: ring with #ff8918
```

### Build a Page Layout

```
Background: #0a0a0a
Max-width: 1280px, centered
Grid: 4px base
Responsive: mobile-first, breakpoints from Section 9
```

### Build a Stats Card

```
Surface: #1a1a1a
Label: #999999 (muted, 12px, uppercase)
Value: #ffffff (primary, 24-32px, bold)
Status: use success/warning/danger from Section 2
```

### Build a Form

```
Input bg: #0a0a0a
Input border: 1px solid #3d3d3d
Focus: border-color #ff8918
Label: #999999 12px
Spacing: 16px between fields
Radius: 10px
```

### General Component

```
1. Read DESIGN.md Sections 2-6 for tokens
2. Colors: only from palette
3. Font: IBM Plex Sans, type scale from Section 3
4. Spacing: 4px grid
5. Components: match patterns from Section 4
6. Elevation: shadow tokens
```

## Bundled Fonts (fonts/)

The following font files are bundled in the `fonts/` directory:

- `fonts/IBMPlexSans-Bold.ttf`
- `fonts/IBMPlexSans-ExtraLight.ttf`
- `fonts/IBMPlexSans-Light.ttf`
- `fonts/IBMPlexSans-Medium.ttf`
- `fonts/IBMPlexSans-Regular.ttf`
- `fonts/IBMPlexSans-SemiBold.ttf`
- `fonts/IBMPlexSans-Thin.ttf`

Use these local font files in `@font-face` declarations instead of fetching from Google Fonts.

