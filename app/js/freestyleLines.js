// Everything Aaki says in Freestyle. To use a recorded voice clip for a line, add the file to
// audio/manifest.json under the key shown in the comment (colours and tools: "color.red", "tool.pencil").
export const FS_LINES = {
  welcome: "Freestyle! Pick a colour and draw anything you like.",
  saved: "Saved! Your drawing is safe.",
  savedOffline: "You're offline. I saved it on this device and will send it later.",
  saveFailed: "I couldn't save that. Please try again.",
  nothingToUndo: "Nothing to undo.",
  nothingToRedo: "Nothing to redo.",
  undo: "Undone.",
  redo: "Done again.",
  layerAdded: (name) => `${name} added.`,
  layerSelected: (name) => `${name} selected.`,
  layerDeleted: "Layer deleted.",
  layerMax: "You can have up to six layers.",
  layerLast: "You need at least one layer.",
  layerHidden: "This layer is hidden. Turn it on to draw.",
  layerShown: (name) => `${name} is showing.`,
  layerHide: (name) => `${name} is hidden.`,
  newPage: "A fresh page. Let's draw!",
  drawFirst: "Draw something first, then you can watch it.",
  small: "Small", medium: "Medium", big: "Big",
};
export const FT = (key, ...args) => {
  const v = FS_LINES[key];
  return typeof v === 'function' ? v(...args) : (v || '');
};
