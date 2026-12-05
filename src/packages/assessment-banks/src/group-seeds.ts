import type { Domain } from './domains.js';
import type { Band } from './outcome.js';

export interface GroupSeed {
  name: string;
  description: string;
  tags: string[];
  seed: Record<Domain, number>;
  minBand: Band;
  maxBand: Band;
  capacity: number;
  cadence: 'weekly' | 'biweekly';
  weekday: number;
  time: string;
}

export const GROUP_SEEDS: readonly GroupSeed[] = [
  {
    name: 'Weathering Low Moods',
    description:
      'A compassionate space for those navigating depression and persistent sadness. We share coping strategies and support each other through difficult times.',
    tags: ['depression', 'low-mood', 'emotional-distress'],
    seed: { depression: 1.4, anxiety: -0.8, trauma: -1.2, sleep: 0, social: -0.8, selfWorth: 0.2 },
    minBand: 'MILD',
    maxBand: 'SEVERE',
    capacity: 12,
    cadence: 'weekly',
    weekday: 1,
    time: '18:00',
  },
  {
    name: 'Finding Light Again',
    description:
      'For those emerging from deep depression. Focus on rebuilding hope, establishing routines, and celebrating small wins.',
    tags: ['depression-recovery', 'hope', 'rebuilding'],
    seed: { depression: 0.6, anxiety: -1, trauma: -1.4, sleep: 0.4, social: -1, selfWorth: -0.2 },
    minBand: 'MILD',
    maxBand: 'MODERATE',
    capacity: 12,
    cadence: 'weekly',
    weekday: 4,
    time: '19:00',
  },
  {
    name: 'Calming Anxious Minds',
    description:
      'For individuals dealing with generalized anxiety and panic. We practice relaxation techniques and share strategies for managing worry.',
    tags: ['anxiety', 'panic', 'relaxation'],
    seed: {
      depression: -0.4,
      anxiety: 1.6,
      trauma: -1.4,
      sleep: -0.6,
      social: 1.6,
      selfWorth: 0.2,
    },
    minBand: 'MILD',
    maxBand: 'SEVERE',
    capacity: 12,
    cadence: 'weekly',
    weekday: 2,
    time: '19:00',
  },
  {
    name: 'Building Social Bridges',
    description:
      'A gentle space for those struggling with social anxiety. We practice social skills in a supportive environment.',
    tags: ['social-anxiety', 'connection', 'confidence'],
    seed: {
      depression: -0.2,
      anxiety: 1.68,
      trauma: -1.6,
      sleep: -0.4,
      social: 1.68,
      selfWorth: 0,
    },
    minBand: 'MILD',
    maxBand: 'MODERATE',
    capacity: 12,
    cadence: 'weekly',
    weekday: 4,
    time: '20:00',
  },
  {
    name: 'Breaking Anxious Thoughts',
    description:
      'For those whose anxiety is driven by negative thought patterns. We work on managing anxiety and restructuring unhelpful thinking.',
    tags: ['anxiety', 'cognitive', 'ocd', 'worry'],
    seed: {
      depression: -0.2,
      anxiety: 1.2,
      trauma: -1.4,
      sleep: -0.6,
      social: 1.2,
      selfWorth: 1.2,
    },
    minBand: 'MILD',
    maxBand: 'MODERATE',
    capacity: 12,
    cadence: 'weekly',
    weekday: 1,
    time: '20:00',
  },
  {
    name: 'Healing Past Wounds',
    description:
      'A safe and compassionate group for trauma survivors. We work together on processing experiences and reclaiming our lives.',
    tags: ['trauma', 'ptsd', 'healing', 'recovery'],
    seed: { depression: 0.2, anxiety: 0, trauma: 1.68, sleep: 0.2, social: 0, selfWorth: -0.2 },
    minBand: 'MILD',
    maxBand: 'SEVERE',
    capacity: 10,
    cadence: 'biweekly',
    weekday: 3,
    time: '17:30',
  },
  {
    name: 'Trauma-Informed Journeys',
    description:
      'For those working through childhood or complex trauma. A professionally supported space for gentle processing.',
    tags: ['complex-trauma', 'childhood', 'healing'],
    seed: { depression: 0.8, anxiety: 0.2, trauma: 1.52, sleep: 0.6, social: 0.2, selfWorth: 0.2 },
    minBand: 'MODERATE',
    maxBand: 'SEVERE',
    capacity: 8,
    cadence: 'weekly',
    weekday: 6,
    time: '14:00',
  },
  {
    name: 'Reshaping Thought Patterns',
    description:
      'For those working on negative thinking patterns and rumination. We practice CBT techniques together.',
    tags: ['cognitive', 'thinking-patterns', 'cbt', 'mindfulness'],
    seed: {
      depression: 0,
      anxiety: -0.4,
      trauma: -1.4,
      sleep: -0.6,
      social: -0.4,
      selfWorth: 1.52,
    },
    minBand: 'MILD',
    maxBand: 'MODERATE',
    capacity: 12,
    cadence: 'weekly',
    weekday: 5,
    time: '18:30',
  },
  {
    name: 'Quieting the Inner Critic',
    description:
      'For those struggling with perfectionism and harsh self-judgment. Learn self-compassion and balanced thinking.',
    tags: ['perfectionism', 'self-criticism', 'self-compassion'],
    seed: { depression: 0.4, anxiety: 0, trauma: -1.6, sleep: -0.4, social: 0, selfWorth: 1.4 },
    minBand: 'MINIMAL',
    maxBand: 'MODERATE',
    capacity: 12,
    cadence: 'weekly',
    weekday: 3,
    time: '19:00',
  },
  {
    name: 'Regaining Daily Balance',
    description:
      'Supporting those struggling with sleep, daily routines, and functional impairment. We share practical strategies.',
    tags: ['sleep', 'routine', 'functioning', 'balance'],
    seed: { depression: -0.2, anxiety: -1, trauma: -1.4, sleep: 1.52, social: -1, selfWorth: -0.6 },
    minBand: 'MILD',
    maxBand: 'MODERATE',
    capacity: 12,
    cadence: 'weekly',
    weekday: 6,
    time: '10:00',
  },
  {
    name: 'Sleep Wellness Circle',
    description:
      'Focused on improving sleep quality and managing insomnia. Evidence-based sleep hygiene practices.',
    tags: ['insomnia', 'sleep', 'rest', 'wellness'],
    seed: {
      depression: -0.6,
      anxiety: -0.8,
      trauma: -1.6,
      sleep: 1.68,
      social: -0.8,
      selfWorth: -0.4,
    },
    minBand: 'MINIMAL',
    maxBand: 'MODERATE',
    capacity: 12,
    cadence: 'weekly',
    weekday: 2,
    time: '21:00',
  },
  {
    name: 'Rising Through Struggles',
    description:
      'For those dealing with both emotional difficulties and practical life challenges. A community for holistic recovery.',
    tags: ['depression', 'functioning', 'holistic'],
    seed: { depression: 1, anxiety: -0.6, trauma: -1, sleep: 1, social: -0.6, selfWorth: -0.2 },
    minBand: 'MODERATE',
    maxBand: 'SEVERE',
    capacity: 12,
    cadence: 'weekly',
    weekday: 0,
    time: '16:00',
  },
  {
    name: 'Intensive Healing Circle',
    description:
      'A professionally moderated group for those facing significant challenges across multiple areas.',
    tags: ['intensive', 'crisis', 'professional', 'recovery'],
    seed: { depression: 1.28, anxiety: 0.6, trauma: 0.4, sleep: 1, social: 0.6, selfWorth: 0.6 },
    minBand: 'MODERATE',
    maxBand: 'SEVERE',
    capacity: 8,
    cadence: 'weekly',
    weekday: 5,
    time: '17:00',
  },
  {
    name: 'Nurturing Mental Wellness',
    description:
      'A preventative group for those with mild concerns who want to maintain good mental health and develop resilience.',
    tags: ['wellness', 'prevention', 'self-care', 'resilience'],
    seed: {
      depression: -0.88,
      anxiety: -0.88,
      trauma: -1.6,
      sleep: -1,
      social: -0.88,
      selfWorth: -1,
    },
    minBand: 'MINIMAL',
    maxBand: 'MILD',
    capacity: 12,
    cadence: 'biweekly',
    weekday: 3,
    time: '19:30',
  },
  {
    name: 'Mindful Living',
    description:
      'Practice mindfulness and meditation together. Open to all levels, focused on stress reduction.',
    tags: ['mindfulness', 'meditation', 'stress-reduction'],
    seed: {
      depression: -0.6,
      anxiety: -0.6,
      trauma: -1.4,
      sleep: -0.8,
      social: -0.6,
      selfWorth: -0.2,
    },
    minBand: 'MINIMAL',
    maxBand: 'MODERATE',
    capacity: 12,
    cadence: 'weekly',
    weekday: 0,
    time: '09:00',
  },
  {
    name: 'Navigating Life Changes',
    description:
      'For those going through major life transitions—job changes, relationships, moving. Share and support.',
    tags: ['transitions', 'change', 'adjustment', 'support'],
    seed: { depression: 0, anxiety: 0, trauma: -1.2, sleep: 0.2, social: 0, selfWorth: -0.2 },
    minBand: 'MINIMAL',
    maxBand: 'MODERATE',
    capacity: 12,
    cadence: 'weekly',
    weekday: 1,
    time: '19:30',
  },
  {
    name: 'Burnout Recovery',
    description:
      'For professionals experiencing or recovering from burnout. Focus on boundaries, rest, and sustainable work-life balance.',
    tags: ['burnout', 'work-stress', 'boundaries', 'recovery'],
    seed: { depression: 0.6, anxiety: -0.6, trauma: -1.4, sleep: 1.2, social: -0.6, selfWorth: 0 },
    minBand: 'MILD',
    maxBand: 'MODERATE',
    capacity: 12,
    cadence: 'weekly',
    weekday: 4,
    time: '18:00',
  },
  {
    name: 'Grief & Loss Support',
    description:
      'A compassionate space for those grieving the loss of loved ones. Share memories and find comfort in community.',
    tags: ['grief', 'loss', 'bereavement', 'healing'],
    seed: { depression: 1, anxiety: -1, trauma: 0.6, sleep: 0.4, social: -1, selfWorth: -0.4 },
    minBand: 'MILD',
    maxBand: 'SEVERE',
    capacity: 10,
    cadence: 'biweekly',
    weekday: 6,
    time: '11:00',
  },
  {
    name: 'Young Adults Connect',
    description:
      'For ages 18-25 navigating mental health challenges during early adulthood. Peer support and shared experiences.',
    tags: ['young-adults', 'peer-support', 'college-age'],
    seed: { depression: 0, anxiety: 0.2, trauma: -1.2, sleep: 0, social: 0.2, selfWorth: 0 },
    minBand: 'MINIMAL',
    maxBand: 'MODERATE',
    capacity: 12,
    cadence: 'weekly',
    weekday: 5,
    time: '20:00',
  },
];
