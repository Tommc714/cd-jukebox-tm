export const QUEUE_EXIT_ANIMATION_MS = 1000;

export const QUEUE_EXIT_ANIMATIONS = [
  { value: 'bounce', label: 'Bouncy pop', emoji: '🎈' },
  { value: 'spin', label: 'Spin away', emoji: '💿' },
  { value: 'rocket', label: 'Rocket launch', emoji: '🚀' },
  { value: 'sparkle', label: 'Stardust sparkle', emoji: '✨' },
  { value: 'swoosh', label: 'Swoosh off', emoji: '💨' },
  { value: 'fold', label: 'Paper fold', emoji: '📜' },
  { value: 'wiggle', label: 'Happy wiggle', emoji: '🎵' },
  { value: 'confetti', label: 'Confetti pop', emoji: '🎉' },
];

export const LEGACY_EXIT_ANIMATIONS = {
  slide: 'swoosh',
  blast: 'rocket',
};

export function pickRandomExitAnimation() {
  return QUEUE_EXIT_ANIMATIONS[Math.floor(Math.random() * QUEUE_EXIT_ANIMATIONS.length)].value;
}

export function normalizeQueueExitAnimation(value) {
  if (!value || value === 'none') return 'none';
  if (value === 'random') return 'random';
  if (LEGACY_EXIT_ANIMATIONS[value]) return LEGACY_EXIT_ANIMATIONS[value];
  return QUEUE_EXIT_ANIMATIONS.some((animation) => animation.value === value) ? value : 'none';
}
