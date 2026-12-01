// Loading-screen poses of Jean-Claude (~17 KB each). Kept in a plain module so
// both the server layout (preload) and the client loader can import it.
export const MASCOT_POSES = [1, 2, 3, 4, 5].map(
  (n) => `/loading/jean-claude-${n}.webp`,
);
