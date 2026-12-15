export const state = {
  user: null,
  children: [],
  child: null,
  levels: [],
  progress: {},        // { levelId: { status, best, attempts } }
  micAllowed: false,
  consent: null,       // { terms, mic } captured on the Terms screen
};
