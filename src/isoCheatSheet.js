/**
 * Laminated one-card ISO call cheat sheet — speed + confidence, not theory.
 */

export const ISO_CHEAT_TITLE = 'ISO call cheat sheet';

export const ISO_CHEAT_SUBTITLE = 'Keep this in front of you on the call';

export const ISO_CHEAT_SECTIONS = [
  {
    id: 'open',
    icon: '🎯',
    title: 'Open',
    lines: [
      'Hey [Name], is now a good time to talk?',
      'I looked at your vehicle with my ASE-certified technician.',
    ],
  },
  {
    id: 'media',
    icon: '📸',
    title: 'Media',
    lines: ['Did you get a chance to see the pictures/videos I sent?'],
  },
  {
    id: 'good-problem',
    icon: '🔍',
    title: 'Good → problem',
    lines: [
      'Good news—[1–2 things are good].',
      'We did find [issue]…',
      '👉 GREAT NEWS: we caught it early / can fix it today / prevent bigger damage',
      'Did you see that in the video?',
    ],
  },
  {
    id: 'safety-investment',
    icon: '⚠️',
    title: 'Safety + investment',
    lines: [
      'That becomes a safety concern because [simple reason].',
      'Your total investment today is $____…',
      '👉 GREAT NEWS: this comes with our 2-year / 24,000-mile nationwide warranty.',
    ],
  },
  {
    id: 'close',
    icon: '🔨',
    title: 'Close',
    lines: [
      'I’ll go ahead and get the parts ordered and get started.',
      'I’ll call you in [time] with an update—still the best number?',
      'And we’ll complete your complimentary bumper-to-bumper inspection while it’s here.',
    ],
  },
];

export const ISO_CHEAT_FLOW = 'Permission → Media → Good → Problem → Price → Close';

export const ISO_CHEAT_RULES = [
  'Ask questions (don’t talk nonstop)',
  'GREAT NEWS after EVERY problem + price',
  'Assume the sale (don’t ask for permission)',
];
