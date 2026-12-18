# UPTIMEGRID Frontend Design System

## Visual Identity & References
- **Primary Reference**: Figma design & prototype (`6eLfmSzrBTiGV5mZaGVCeY/Untitled`, node `0-1`), preserving UPTIMEGRID industrial black backgrounds (`#080A0C`), amber-yellow accents (`#FFC400`, `#F59E0B`), metallic exploded bearing assembly, Space Grotesk + Inter + JetBrains Mono typography, and industrial mission-control density (no purple gradients, no consumer e-commerce shopping cart aesthetic).
- **Direct Figma/Stitch Access**: Direct Figma API/MCP and Google Stitch MCP are not attached in this environment; all tokens, exploded mechanical bearing vector assembly, and industrial layouts are implemented directly in self-contained React + Tailwind v4 + Framer Motion components with zero runtime dependency on Figma or Stitch.

## Color Tokens

### Dark Mode (Default)
- `--ug-bg`: `#080A0C`
- `--ug-surface`: `#111418`
- `--ug-surface-elevated`: `#191D22`
- `--ug-border`: `#262B33`
- `--ug-accent`: `#FFC400`
- `--ug-accent-secondary`: `#F59E0B`
- `--ug-accent-ink`: `#080A0C`
- `--ug-text`: `#F5F5F5`
- `--ug-text-muted`: `#94A3B8`
- `--ug-emergency`: `#EF4444`
- `--ug-success`: `#22C55E`
- `--ug-warning`: `#F59E0B`

### Light Mode
- `--ug-bg`: `#F5F6F8`
- `--ug-surface`: `#FFFFFF`
- `--ug-surface-elevated`: `#E9EDF1`
- `--ug-border`: `#D1D9E2`
- `--ug-accent`: `#D97706` (accessible amber contrast on light backgrounds) / `#FFC400` surface badge
- `--ug-accent-secondary`: `#B45309`
- `--ug-accent-ink`: `#111827`
- `--ug-text`: `#111827`
- `--ug-text-muted`: `#475569`
- `--ug-emergency`: `#DC2626`
- `--ug-success`: `#16A34A`

## Typography
- **Headings**: `Space Grotesk` (bold, tight industrial tracking)
- **Body / Interface**: `Inter`
- **Technical Specs / Part Numbers / Coordinates**: `JetBrains Mono`
