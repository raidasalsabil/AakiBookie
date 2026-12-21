// Scenario 1: Village Scenery. This file is DATA: the same tutor and drawing engine run every scenario.
// Teaching path: shapes → combining shapes into objects → nature → a full scene → colour. Other scenarios
// choose their own order (for example "My Family" starts with questions, then people).
const TIMES = {
  morning:   { backdrop: { sky: '#FFE8B0', hills: '#8FD08F', ground: '#A8DC72' }, place: [{ kind: 'sun', x: 0.2, y: 0.2 }] },
  afternoon: { backdrop: { sky: '#9ED8FF', hills: '#8FD08F', ground: '#A5D96A' }, place: [{ kind: 'sun', x: 0.78, y: 0.16 }] },
  evening:   { backdrop: { sky: '#FFB27A', hills: '#6FB36F', ground: '#8FCB62' }, place: [{ kind: 'sun', x: 0.24, y: 0.45, s: 1.15, colors: { sun: '#FF8A3D' } }] },
  night:     { backdrop: { sky: '#2B3A7A', hills: '#3C7D4A', ground: '#4F9A58' }, place: [{ kind: 'moon', x: 0.76, y: 0.17 }, { kind: 'star', x: 0.2, y: 0.14 }, { kind: 'star', x: 0.48, y: 0.26 }, { kind: 'star', x: 0.9, y: 0.34 }] },
};

export default {
  id: 'village',
  welcomeBack: 'Welcome back to your village! Keep drawing, or tell me what you would like to change.',
  doneText: 'Your village is saved! Come back any time to change it.',
  help: "You can tap Add things, draw with your finger, or tell me what to do, like 'add a boat' or 'make the tree bigger'. Use the arrow buttons to move things.",
  initial: { backdrop: { sky: '#FFFFFF', hills: '#F5F5F5', ground: '#FFFFFF' } },
  riverColour: (a) => (a.time === 'night' ? '#2D5DA8' : '#4DABF7'),
  blockedKinds: ['cow', 'duck', 'boy', 'girl', 'man', 'woman'],

  // what the child can add (the tray)
  tray: [
    { id: 'homes', label: 'Homes', icon: '🏠', items: ['house', 'hut'] },
    { id: 'plants', label: 'Plants', icon: '🌳', items: ['tree', 'jackfruit', 'palm', 'banana', 'bamboo', 'flower', 'shapla', 'paddy'] },
    { id: 'animals', label: 'Animals', icon: '🐦', items: ['bird', 'fish'] },
    { id: 'sky', label: 'Sky', icon: '☁️', items: ['sun', 'moon', 'star', 'cloud'] },
    { id: 'water', label: 'Water', icon: '🛶', items: ['nouka', 'pond'] },
  ],

  phases: [
    { id: 'intro', type: 'say', button: "Let's go!",
      lines: ['Welcome to a Bangladeshi village!', 'We will draw houses, trees, a river and a big sky together.', 'There is no hurry, and you can draw anything you like.'] },

    { id: 'q-time', type: 'ask', question: { key: 'time', text: 'What time of day is it in your village?',
      choices: [
        { id: 'morning', label: 'Morning', emoji: '🌅', words: ['morning', 'sunrise', 'dawn', 'সকাল'], reply: 'A fresh, bright morning!' },
        { id: 'afternoon', label: 'Afternoon', emoji: '☀️', words: ['afternoon', 'daytime', 'day', 'noon', 'midday', 'দুপুর', 'বিকেল'], reply: 'A sunny afternoon!' },
        { id: 'evening', label: 'Evening', emoji: '🌇', words: ['evening', 'sunset', 'dusk', 'সন্ধ্যা'], reply: 'A glowing evening!' },
        { id: 'night', label: 'Night', emoji: '🌙', words: ['night', 'dark', 'moon', 'রাত'], reply: 'A quiet night with stars!' }],
      apply: () => null } },

    { id: 'q-river', type: 'ask', question: { key: 'river', type: 'yesno', text: 'Is there a river in your village?',
      choices: [
        { id: 'yes', label: 'Yes', emoji: '🌊', words: ['yes', 'river', 'there is', 'নদী', 'আছে', 'হ্যাঁ'], reply: 'A river! Lovely.' },
        { id: 'no', label: 'No', emoji: '🙅', words: ['no', 'not', 'না', 'নেই'], reply: 'No river. A pond might be nice later!' }],
      apply: () => null } },

    { id: 'build-river', type: 'build', when: (a) => a.river === 'yes',
      intro: "Let's draw the river with two curved lines.",
      steps: [
        { shape: 'curve', say: 'Trace the faint top edge of the river.', how: 'Curve from left to right.',
          praise: 'That is the top edge!', guide: () => ({ path: [[0, 0.74], [0.45, 0.66, 1, 0.74]] }) },
        { shape: 'curve', say: 'Trace the lower edge of the river.', how: 'Curve across the page again, a little lower.',
          praise: 'You drew a river!', guide: () => ({ path: [[0, 0.9], [0.45, 0.82, 1, 0.9]] }) },
      ], done: 'You can paint the river with the Colour bucket.' },

    { id: 'build-house', type: 'build',
      intro: "Let's build a house out of simple shapes. A house is a square and a triangle.",
      steps: [
        { shape: 'square', say: 'Trace the faint square with your finger. It is the wall of the house.', how: 'Start at the top left. Go right, then down, then left, then back up.',
          praise: 'A square! That is the wall.', guide: () => ({ shape: 'square', cx: 0.3, cy: 0.65, w: 0.22, h: 0.22 }) },
        { shape: 'triangle', say: 'Trace the faint triangle on top for the roof.', how: 'Start at a bottom corner, go up to a point, come down to the other corner, then close it.',
          praise: 'A triangle roof!', guide: ({ prev }) => (prev ? { shape: 'triangle', cx: prev.center[0], cy: prev.bbox.y0 - 0.07, w: Math.max(prev.bbox.w * 1.2, 0.16), h: 0.14 } : { shape: 'triangle', cx: 0.3, cy: 0.5, w: 0.22, h: 0.14 }) },
      ],
      place: { kind: 'house', x: 0.3, y: 0.62 },
      done: 'You built a house from a square and a triangle. Shapes can build anything!' },

    { id: 'q-houses', type: 'ask', question: { key: 'houses', type: 'number', text: 'Would you like more houses in your village?',
      choices: [
        { id: 'none', label: 'Not now', emoji: '🙅', value: 0, words: ['none', 'no', 'not now', 'zero', 'no more', 'না'], reply: 'One house is cosy.' },
        { id: 'one', label: 'One more', emoji: '1️⃣', value: 1, words: ['one', '1', 'একটা', 'একটি', 'এক'], reply: 'One more house!' },
        { id: 'two', label: 'Two more', emoji: '2️⃣', value: 2, words: ['two', '2', 'দুটো', 'দুটি', 'দুই'], reply: 'Two more houses!' },
        { id: 'three', label: 'Three more', emoji: '3️⃣', value: 3, words: ['three', '3', 'তিনটি', 'তিন'], reply: 'Three more houses. A whole neighbourhood!' }],
      apply: () => null } },

    { id: 'build-tree', type: 'build',
      intro: "Let's draw a tree with two curved lines and a round canopy.",
      steps: [
        { shape: 'curve', say: 'Trace this faint curve for one side of the trunk.', how: 'Start near the top and curve down.',
          praise: 'That is one side of the trunk!', guide: () => ({ path: [[0.72, 0.61], [0.67, 0.7, 0.71, 0.79]] }) },
        { shape: 'curve', say: 'Trace the next curve for the other side of the trunk.', how: 'Draw a second curve alongside the first.',
          praise: 'Now your trunk has two sides!',
          guide: ({ prev }) => ({ path: [prev.start, [(prev.start[0] + prev.end[0]) / 2 + 0.045, (prev.start[1] + prev.end[1]) / 2, ...prev.end]] }) },
        { shape: 'circle', say: 'Trace the round canopy above the trunk.', how: 'Go around and close the circle.',
          praise: 'Round, leafy branches!', guide: ({ prev }) => ({ shape: 'circle', cx: prev.center[0] - 0.017, cy: Math.max(0.1, prev.bbox.y0 - 0.09), w: 0.2, h: 0.2 }) },
      ],
      place: { kind: 'tree', x: 0.72, y: 0.62 },
      done: 'A tree from curved lines and a circle. You are a real artist!' },

    { id: 'q-life', type: 'ask', question: { key: 'life', multi: true, text: 'Who lives in your village? Pick animals you would like to draw.',
      choices: [
        { id: 'bird', label: 'Bird', emoji: '🐦', words: ['bird', 'birds', 'পাখি'] }, { id: 'fish', label: 'Fish', emoji: '🐟', words: ['fish', 'মাছ'] }],
      replyMany: 'What a lively village!', replyNone: 'A quiet village. That is nice too!',
      apply: () => null } },

    { id: 'scene', type: 'free',
      text: "Now it is your village! Use the brush to draw any extra houses, trees or animals you chose. You can also draw anything you imagine." },

    { id: 'colour', type: 'colour',
      text: 'Time for colour! Pick a colour, then tap a house, a tree, the sky or the grass to paint it. Any colours you like are great!' },

    { id: 'finish', type: 'finish', text: 'Your village looks wonderful! Would you like to add anything else, or finish and save?' },
  ],

  // Suggestions that adapt to what is already in the picture
  ideas: [
    { id: 'tree', when: (s) => !s.any('tree', 'palm', 'jackfruit', 'banana'), text: 'Villages have lots of trees. How about a coconut palm?', label: 'Coconut palm', emoji: '🌴', add: { kind: 'palm' } },
    { id: 'paddy', when: (s) => !s.any('paddy'), text: 'Rice fields are everywhere in Bangladesh. Shall we add a paddy field?', label: 'Paddy field', emoji: '🌾', add: { kind: 'paddy' } },
    { id: 'nouka', when: (s) => s.hasRiver && !s.any('nouka'), text: 'You have a river! A nouka boat would look lovely on it.', label: 'Nouka boat', emoji: '🛶', add: { kind: 'nouka', place: { zone: 'water' } } },
    { id: 'sky', when: (s) => !s.any('bird', 'cloud'), text: 'Birds and clouds make the sky come alive.', label: 'A bird', emoji: '🐦', add: { kind: 'bird' } },
    { id: 'shapla', when: (s) => (s.hasRiver || s.any('pond')) && !s.any('shapla'), text: 'Shapla, the water lily, grows on ponds and rivers. It is the national flower!', label: 'Shapla', emoji: '🪷', add: { kind: 'shapla', place: { zone: 'water' } } },
    { id: 'flower', when: (s) => !s.any('flower'), text: 'A few flowers would make the grass colourful.', label: 'A flower', emoji: '🌸', add: { kind: 'flower' } },
  ],
  colourIdeas: [
    { text: 'Try painting the sky a new colour. Orange for sunset, or deep blue for night!' },
    { text: 'Leaves are often green, but you can use any colour. Yellow and blue mixed together make green.' },
    { when: (s) => s.hasRiver, text: 'Rivers can be blue, or brown like the Padma after the rain.' },
    { text: 'Houses can be any colour you like, even pink or purple!' },
    { text: 'Try a warm colour like red or orange next to a cool colour like blue. They make each other pop!' },
  ],
};
