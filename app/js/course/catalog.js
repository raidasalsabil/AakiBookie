// The course catalogue: all 15 adventures, in the order children meet them. Only `ready` ones can be opened;
// each ready adventure is a data file in ./scenarios loaded on demand. The order gradually introduces:
// basic shapes → combining shapes → natural elements → complete scenery → colour → complex compositions.
export const COURSE = {
  id: 'picture-adventures',
  title: 'Picture Adventures',
  tagline: 'Fifteen drawing adventures with Aaki. Talk, tap or draw: your picture, your way.',
  price: '৳999 / year',
  freePreview: ['village'],              // adventures anyone can try before buying
  skills: ['Basic shapes', 'Combining shapes into things', 'Drawing nature', 'Building a whole scene', 'Colours and mixing', 'Bigger, richer pictures'],
};

export const SCENARIOS = [
  { id: 'village', n: 1, emoji: '🏡', title: 'Village Scenery', summary: 'Build a Bangladeshi village with houses, trees, a river and a big sky.', focus: 'Shapes → houses and trees → a whole scene', ready: true, load: () => import('./scenarios/village.js') },
  { id: 'town', n: 2, emoji: '🏙️', title: 'Town Scenery', summary: 'Buildings, roads, shops, rickshaws and vehicles.', focus: 'Rectangles and squares make buildings', ready: false },
  { id: 'space', n: 3, emoji: '🚀', title: 'Space Adventure', summary: 'Planets, rockets, stars and astronauts.', focus: 'Circles, triangles and rockets', ready: false },
  { id: 'animals', n: 4, emoji: '🦁', title: 'Animal Kingdom', summary: 'Animals, trees, mountains and their habitats.', focus: 'Animals from simple shapes', ready: false },
  { id: 'family', n: 5, emoji: '👨‍👩‍👧', title: 'My Family', summary: 'A picture of the people you choose, just the way you want it.', focus: 'People, and a picture that is about you', ready: false },
  { id: 'rain', n: 6, emoji: '🌧️', title: 'A Rainy Day', summary: 'Clouds, raindrops, umbrellas and puddles.', focus: 'Weather and cool colours', ready: false },
  { id: 'garden', n: 7, emoji: '🌻', title: 'My Garden', summary: 'Flowers, butterflies, plants and insects.', focus: 'Natural details and patterns', ready: false },
  { id: 'underwater', n: 8, emoji: '🐠', title: 'Underwater World', summary: 'Fish, coral, seaweed and submarines.', focus: 'Colour combinations', ready: false },
  { id: 'beach', n: 9, emoji: '🏖️', title: 'A Day at the Beach', summary: 'Sun, waves, sandcastles and boats.', focus: 'Layers: near and far', ready: false },
  { id: 'school', n: 10, emoji: '🏫', title: 'My School', summary: 'School buildings, classrooms and playgrounds.', focus: 'Bigger compositions', ready: false },
  { id: 'birthday', n: 11, emoji: '🎂', title: 'Birthday Celebration', summary: 'Cakes, balloons, gifts and decorations.', focus: 'Patterns and bright colours', ready: false },
  { id: 'winter', n: 12, emoji: '⛄', title: 'Winter Wonderland', summary: 'Seasonal scenery and winter activities.', focus: 'Seasons and light colours', ready: false },
  { id: 'farm', n: 13, emoji: '🚜', title: 'My Farm', summary: 'Farm animals, barns, crops and tractors.', focus: 'Rows, repeats and planning a scene', ready: false },
  { id: 'fairytale', n: 14, emoji: '🏰', title: 'Fairy Tale World', summary: 'Castles, dragons and magical scenery.', focus: 'Imagination and story pictures', ready: false },
  { id: 'playground', n: 15, emoji: '🛝', title: 'My Dream Playground', summary: 'Slides, swings, friends and playground equipment.', focus: 'Your own complex composition', ready: false },
];
export const scenarioMeta = (id) => SCENARIOS.find((s) => s.id === id);
