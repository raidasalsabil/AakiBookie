import assert from 'node:assert/strict';
import { parse, normalize } from '../js/course/nlu.js';

const check = (text, want) => {
  const r = parse(text);
  for (const [k, v] of Object.entries(want)) assert.deepEqual(r[k], v, `"${text}" → ${k}: wanted ${JSON.stringify(v)}, got ${JSON.stringify(r[k])} (intent ${r.intent})`);
};
// the examples from the brief
check('I want to colour now.', { intent: 'colourMode' });
check('Put a tree here.', { intent: 'add', kind: 'tree', place: { ref: 'here' } });
check('I want to add my sister.', { intent: 'add', kind: 'girl' });
check("I don't want to draw anymore.", { intent: 'quit' });
check('Can I add a bird?', { intent: 'add', kind: 'bird' });
// more everyday phrases
check('add a house on the left', { intent: 'add', kind: 'house', place: { h: 'left' } });
check('put a boat on the river', { intent: 'add', kind: 'nouka', place: { zone: 'water' } });
check('I want to add my mother and father', { intent: 'add', kind: 'woman' });
check('make the tree green', { intent: 'colourThing', kind: 'tree', colour: 'green' });
check('colour the sky blue', { intent: 'colourThing', area: 'sky', colour: 'blue' });
check('paint the river sky blue', { intent: 'colourThing', area: 'river', colour: 'skyblue' });
check('I want to colour the sun orange', { intent: 'colourThing', kind: 'sun', colour: 'orange' });
check('red', { intent: 'pickColour', colour: 'red' });
check('use hot pink', { intent: 'pickColour', colour: 'magenta' });
check('remove the cow', { intent: 'remove', kind: 'cow' });
check('delete that', { intent: 'remove' });
check('move the house to the left', { intent: 'move', kind: 'house', direction: 'left' });
check('make the house bigger', { intent: 'bigger' });
check('make it smaller', { intent: 'smaller' });
check("I'm done", { intent: 'finish' });
check('stop', { intent: 'quit' });
check('undo', { intent: 'undo' });
check('skip', { intent: 'skip' });
check('yes please', { intent: 'yes' });
check('no', { intent: 'no' });
check('two', { intent: 'number', count: 2 });
check('I want three houses', { intent: 'add', kind: 'house', count: 3 });
check('what should I do', { intent: 'help' });
check('can you say that again', { intent: 'repeat' });
check('I want to draw', { intent: 'drawMode' });
check('a cow near the house', { intent: 'add', kind: 'cow', place: { near: 'house' } });
check('bird', { intent: 'add', kind: 'bird' });
check('what is this', { intent: 'whatIsThis' });
// Bangla
check('একটা গাছ দাও', { intent: 'add', kind: 'tree' });
check('নৌকা যোগ করো', { intent: 'add', kind: 'nouka' });
check('আকাশ নীল করো', { intent: 'colourThing', area: 'sky', colour: 'blue' });
check('আর আঁকতে চাই না', { intent: 'quit' });
check('হ্যাঁ', { intent: 'yes' });
check('আমি রং করতে চাই', { intent: 'colourMode' });
check('আবার বলো', { intent: 'repeat' });
assert.equal(normalize('আবার বলো!'), 'আবার বলো');          // Bangla vowel signs survive cleaning
assert.equal(parse('৩টা বাড়ি দাও').count, 3);               // Bangla digits
assert.equal(parse('').intent, 'unknown'); assert.equal(parse('hmmm blah').intent, 'unknown');
console.log('Speech understanding tests passed');
