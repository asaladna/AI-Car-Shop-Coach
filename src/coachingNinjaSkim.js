/**
 * Static “skim first” coaching content for Coaching Corner — trainable system, not tips-only.
 */

export const SALES_FLOW_BEATS = [
  'Control the call (time check)',
  'Build credibility',
  'Confirm media (pics / video)',
  'Positive → positive → problem',
  'Safety / consequence framing',
  'Investment (not “price”) + GREAT NEWS',
  'Warranty + assume the sale',
  'Lock next step',
  'Set expectation for next touch',
];

export const NON_NEGOTIABLE_RULES = [
  'Never answer “how much” before “what it is.”',
  'Always give two positives before the problem.',
  'Every problem → GREAT NEWS right after (e.g. caught early).',
  'Every investment → GREAT NEWS right after (warranty / value).',
  'Roll straight into the order / next step — assume the sale.',
];

export const MUST_MASTER_LINES = [
  {
    label: 'When they rush “how much?”',
    line:
      'Before I give you the exact number, let me walk you through what we found so it makes sense—this’ll only take a second.',
  },
  {
    label: 'Investment + value anchor',
    line:
      'Your total investment today is $____. Great news—this comes with our 2-year, 24,000-mile nationwide warranty, so you’re covered no matter where you go.',
  },
];

export const INTERRUPT_PLAYBOOK_STEPS = [
  'Acknowledge (“I got you,” “Absolutely”).',
  'Delay the price briefly — use the must-master delay line.',
  'What it is (simple) → symptom → proof from video if possible.',
  'Investment → GREAT NEWS (warranty) → assume sale / 🔨.',
];

export const LEVEL_TWO_PUSH_LINE =
  'Totally fair—the investment is going to be right around $____. Real quick, let me show you what that covers…';

export const POST_CALL_SCORECARD = [
  'Did I ask if now is a good time?',
  'Did I confirm they saw the media (pics/video)?',
  'Did I give 2+ positives before the issue?',
  'Did I say “investment” (not just “price”)?',
  'Did I use GREAT NEWS right after the number?',
  'Did I assume the sale / clear next step?',
];

export const STATIC_DAILY_REPS = [
  '“Your total investment today is $____… great news—this comes with our 2-year, 24,000-mile nationwide warranty.”',
  '“What we found is ____… great news—we caught it before ____.”',
];

export const WHY_IT_WORKS_BLURBS = {
  whatIsIt:
    '“What is it?” = Do I understand enough to trust you? → Keep it simple, tie to symptom, use the video for proof.',
  howMuch:
    '“How much?” = Is this worth it / safe to say yes? → Say investment, anchor GREAT NEWS, don’t pause after the number.',
};

export const FULL_ANYTIME_PRESENTATION_SCRIPT = `Hey [Name], great question—let me walk you through exactly what we found real quick.

I personally inspected your vehicle with my ASE-certified technician, and we did identify what’s causing that concern. I also sent over some pictures and a short video—did you get a chance to take a look at those yet?

Perfect. So we started by checking everything around that system, and I’ve got some good news—[insert 1–2 positives related to system].

Now, what we did find is [simple problem explanation—no jargon].
For example: it’s [leaking / worn down / starting to fail], which is what’s causing [symptom].

Did you happen to see the part in the video where [specific failure point]?

Exactly—that’s the issue we’re looking at. This is something we do want to take care of sooner rather than later because [safety or consequence].
Great news—we caught this before it turned into something more expensive or left you stuck somewhere.

To fix this properly, we’re going to [simple fix explanation—replace/repair/service].

Your total investment today is $[amount].
Great news—this comes with our 2-year, 24,000-mile nationwide warranty, so you’re covered no matter where you go.

So I’m going to go ahead and get everything ordered and get this taken care of while it’s already here.

I’ll give you a call as soon as we’ve got an update—will this still be the best number to reach you at?

And while it’s here, we’ll complete that complimentary bumper-to-bumper inspection just to make sure everything else looks good.`;

export const INTERRUPT_CONTROL_SCRIPT = `Hey [Name], I got you—I’ll make this quick for you.

Before I give you the exact number, let me show you exactly what we found so it actually makes sense—this’ll only take a second.

I personally looked this over with my ASE-certified technician, and I did send over a quick picture/video—did you happen to catch that yet?

Perfect. So the good news is [1–2 positives].

What we found is [very simple issue—1 sentence max].
Did you see the part where [failure point]?

That’s what’s causing [symptom]. This is something that does need attention because [risk].
Great news—we caught it early before it turned into something worse or more expensive.

To fix it properly, we’re going to [simple fix].

Now—your total investment today is $[amount].
Great news—this comes with our 2-year, 24,000-mile nationwide warranty, so you’re completely covered.

And the biggest thing here—we’ve already got it in the shop and can take care of it today, so you don’t have to deal with this again.

I’ll give you an update as soon as we’ve got progress—will this still be the best number to reach you at?

And we’ll also complete that complimentary bumper-to-bumper inspection while it’s here.`;
