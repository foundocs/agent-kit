import { experimentalSearch } from './skill-assets.mjs';

function published(explorer, brief) {
  // Expanded passages are a brief format. JSON negotiates focus separately
  // in compactContext, preserving the existing output shape.
  const focused = brief && explorer.includes('evidence --ranked --focus');
  return { protocol: 'ranked-v1', focused, expand: focused && explorer.includes('evidence --ranked --focus --expand') };
}

// Old servers require experimental:true on focused requests from either profile.
// Future experiments must negotiate a distinct capability and fall back to published.
const profiles = { stable: published, experimental: published };

export function searchProfile(binding, explorer, brief) {
  const select = profiles[experimentalSearch(binding) ? 'experimental' : 'stable'];
  return select(explorer, brief);
}
